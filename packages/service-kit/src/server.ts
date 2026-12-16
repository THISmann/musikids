import { randomUUID } from "node:crypto";
import Fastify, { type FastifyError, type FastifyInstance } from "fastify";
import { z, ZodError } from "zod";
import { codeForStatus, HttpError } from "./errors";

z.config(z.locales.fr());

export interface ServiceOptions {
  name: string;
  logLevel?: string;
  /** Taille maximale d'un corps de requête (1 Mo par défaut). */
  bodyLimit?: number;
  /** Contrôles de disponibilité (`/ready`) : base de données… */
  readiness?: () => Promise<void>;
  /** Service en bordure (la passerelle) : aucun `X-Forwarded-For` reçu n'est cru. */
  edge?: boolean;
}

const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

/**
 * Serveur Fastify commun : journaux structurés sans secrets, identifiant de
 * requête propagé, format d'erreur unique `{ error, message }`, en-têtes de
 * sécurité, routes `/health` et `/ready`.
 */
export function createService(options: ServiceOptions): FastifyInstance {
  const app = Fastify({
    bodyLimit: options.bodyLimit ?? 1024 * 1024,
    // Un seul saut de confiance : la passerelle. Un X-Forwarded-For forgé par le client est ignoré.
    trustProxy: options.edge ? false : (_address: string, hop: number) => hop < 1,
    requestIdHeader: false,
    genReqId: (req) => {
      const given = req.headers["x-request-id"];
      return typeof given === "string" && REQUEST_ID.test(given) ? given : randomUUID();
    },
    logger: {
      level: options.logLevel ?? "info",
      base: { service: options.name },
      redact: {
        paths: ["req.headers.authorization", "req.headers.cookie", 'req.headers["x-internal-token"]', 'res.headers["set-cookie"]'],
        censor: "[masqué]",
      },
    },
  });

  app.addHook("onSend", async (request, reply) => {
    reply.header("x-request-id", request.id);
    reply.header("cache-control", "no-store");
    reply.header("x-content-type-options", "nosniff");
  });

  app.setErrorHandler((error: FastifyError | HttpError | ZodError | Error, request, reply) => {
    if (error instanceof HttpError) {
      if (error.extra.retryAfterMs !== undefined) reply.header("retry-after", String(Math.max(1, Math.ceil(error.extra.retryAfterMs / 1000))));
      if (error.status >= 500) request.log.error({ err: error }, "erreur serveur");
      return reply.status(error.status).send({
        error: error.code,
        message: error.message,
        ...(error.extra.remainingAttempts !== undefined ? { remainingAttempts: error.extra.remainingAttempts } : {}),
      });
    }
    if (error instanceof ZodError) {
      return reply.status(422).send({ error: "validation", message: error.issues[0]?.message ?? "Requête invalide" });
    }
    const status = "statusCode" in error && typeof error.statusCode === "number" ? error.statusCode : 500;
    if (status >= 500) {
      request.log.error({ err: error }, "erreur inattendue");
      return reply.status(500).send({ error: "server", message: "Erreur interne" });
    }
    const code = status === 400 || status === 415 ? "validation" : codeForStatus(status);
    return reply.status(status === 415 ? 422 : status).send({ error: code, message: status === 413 ? "Contenu trop volumineux" : "Requête invalide" });
  });

  app.setNotFoundHandler((_request, reply) => {
    void reply.status(404).send({ error: "not_found", message: "Route inconnue" });
  });

  app.get("/health", async () => ({ status: "ok", service: options.name }));
  app.get("/ready", async (_request, reply) => {
    try {
      await options.readiness?.();
      return { status: "ready", service: options.name };
    } catch {
      return reply.status(503).send({ error: "unavailable", message: "Service indisponible" });
    }
  });

  return app;
}

/** Service démarré : application Fastify et arrêt complet (relais, serveur, base). */
export interface ServiceHandle {
  app: FastifyInstance;
  close(): Promise<void>;
}

/** Démarre l'écoute et arrête proprement sur SIGTERM / SIGINT (docker stop). */
export async function listen(service: ServiceHandle, port: number, host: string): Promise<void> {
  let closing = false;
  const stop = async (signal: string) => {
    if (closing) return;
    closing = true;
    service.app.log.info({ signal }, "arrêt demandé");
    try {
      await service.close();
    } finally {
      process.exit(0);
    }
  };
  process.once("SIGTERM", () => void stop("SIGTERM"));
  process.once("SIGINT", () => void stop("SIGINT"));
  await service.app.listen({ port, host });
}
