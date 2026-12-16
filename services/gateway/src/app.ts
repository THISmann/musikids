import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import replyFrom from "@fastify/reply-from";
import websocket from "@fastify/websocket";
import type { FastifyInstance, FastifyRequest } from "fastify";
import WebSocket from "ws";
import { commonEnv, listEnv, loadEnv } from "@musikids/service-kit/config";
import { HttpError } from "@musikids/service-kit/errors";
import { createService, type ServiceHandle } from "@musikids/service-kit/server";
import { z } from "zod";
import { LIVE_PATH, pathKnown, resolveUpstream, UPLOAD_PATHS, type Upstream } from "./routes";

export type GatewayConfig = ReturnType<typeof loadGatewayConfig>;

const { PORT, HOST, LOG_LEVEL } = commonEnv;

export function loadGatewayConfig(env: NodeJS.ProcessEnv = process.env) {
  return loadEnv(
    {
      PORT,
      HOST,
      LOG_LEVEL,
      IDENTITY_URL: z.url(),
      CONTENT_URL: z.url(),
      CLASSROOM_URL: z.url(),
      PROGRESS_URL: z.url(),
      AUDIT_URL: z.url(),
      SCORES_URL: z.url(),
      LIVE_URL: z.url(),
      /** Origines des deux applications (CORS avec cookies, contrôle d'origine, WebSocket). */
      ALLOWED_ORIGINS: listEnv.pipe(z.array(z.url()).min(1, "au moins une origine")),
      /** Requêtes par minute et par adresse IP, et pour les routes d'authentification. */
      RATE_LIMIT_MAX: z.coerce.number().int().min(10).default(600),
      AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(5).default(60),
      /** Taille maximale d'un enregistrement audio envoyé (octets). */
      MAX_UPLOAD_BYTES: z.coerce.number().int().min(1024).default(20 * 1024 * 1024),
    },
    env,
  );
}

const JSON_LIMIT = 256 * 1024;
const WS_MAX_PAYLOAD = 8 * 1024;
const WS_PENDING_MAX = 8;
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
/**
 * En-têtes jamais transmis aux services : secret interne, adresses forgées par
 * le client, en-têtes de connexion. `expect: 100-continue` (curl, PowerShell)
 * est refusé par le client HTTP du proxy : le relayer donnerait une 503.
 */
const STRIPPED = ["x-internal-token", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-real-ip", "forwarded", "connection", "keep-alive", "expect", "te", "upgrade", "proxy-connection"];

function upstreams(config: GatewayConfig): Record<Upstream, string> {
  const base = (url: string) => url.replace(/\/$/, "");
  return {
    identity: base(config.IDENTITY_URL),
    content: base(config.CONTENT_URL),
    classroom: base(config.CLASSROOM_URL),
    progress: base(config.PROGRESS_URL),
    audit: base(config.AUDIT_URL),
    scores: base(config.SCORES_URL),
  };
}

function pathOf(request: FastifyRequest): string {
  const url = request.raw.url ?? "/";
  const q = url.indexOf("?");
  return q >= 0 ? url.slice(0, q) : url;
}

/** Codes de fermeture qu'on peut relayer (1005/1006 sont réservés). */
function relayableClose(code: number): number {
  return code === 1000 || code === 1001 || code === 1008 || code === 1011 || (code >= 4000 && code <= 4999) ? code : 1011;
}

/** Chargés (await) avant toute route : la limitation de débit s'accroche aux routes à leur déclaration. */
async function registerSecurity(app: FastifyInstance, config: GatewayConfig) {
  const allowed = new Set(config.ALLOWED_ORIGINS.map((o) => new URL(o).origin));

  await app.register(helmet, {
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: "same-site" },
    referrerPolicy: { policy: "no-referrer" },
  });

  await app.register(cors, {
    origin: (origin, cb) => cb(null, origin !== undefined && allowed.has(origin)),
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE"],
    allowedHeaders: ["content-type", "authorization", "x-request-id", "x-requested-with"],
    exposedHeaders: ["retry-after", "x-request-id"],
    maxAge: 600,
  });

  await app.register(rateLimit, {
    global: true,
    timeWindow: 60_000,
    max: (request) => (pathOf(request).startsWith("/v1/auth/") ? config.AUTH_RATE_LIMIT_MAX : config.RATE_LIMIT_MAX),
    keyGenerator: (request) => `${pathOf(request).startsWith("/v1/auth/") ? "auth" : "api"}:${request.ip}`,
    allowList: (request) => pathOf(request) === "/health" || pathOf(request) === "/ready",
    errorResponseBuilder: (_request, context) => new HttpError("rate_limited", "Trop de requêtes, réessaie dans un instant", { retryAfterMs: context.ttl }),
  });

  /**
   * Défense contre les requêtes intersites (CSRF) : toute requête qui modifie
   * quelque chose, et toute ouverture de WebSocket, doit venir d'une des
   * applications. Les navigateurs envoient toujours `Origin` dans ces cas.
   */
  app.addHook("onRequest", async (request) => {
    const isUpgrade = request.headers.upgrade?.toLowerCase() === "websocket";
    if (SAFE_METHODS.has(request.method) && !isUpgrade) return;
    const origin = request.headers.origin;
    if (typeof origin !== "string" || !allowed.has(origin)) throw new HttpError("forbidden", "Origine refusée");
  });
}

function registerBodyParsers(app: FastifyInstance, config: GatewayConfig) {
  // Les corps sont relayés tels quels : seuls le type et la taille sont contrôlés ici,
  // chaque service valide le contenu avec ses schémas.
  app.removeAllContentTypeParsers();
  // Texte et non Buffer : reply-from sérialiserait un Buffer en JSON au lieu de le relayer tel quel.
  app.addContentTypeParser("application/json", { parseAs: "string", bodyLimit: JSON_LIMIT }, (_request, body, done) => done(null, body));
  app.addContentTypeParser("multipart/form-data", (request, payload, done) => {
    if (request.method !== "POST" || !UPLOAD_PATHS.some((p) => p.test(pathOf(request)))) {
      done(new HttpError("validation", "Type de contenu non accepté"), undefined);
      return;
    }
    const length = Number(request.headers["content-length"]);
    if (!Number.isFinite(length) || length <= 0) {
      done(new HttpError("validation", "Taille du contenu requise"), undefined);
      return;
    }
    if (length > config.MAX_UPLOAD_BYTES) {
      done(new HttpError("payload_too_large", "Enregistrement trop volumineux"), undefined);
      return;
    }
    done(null, payload);
  });
}

function registerProxy(app: FastifyInstance, config: GatewayConfig) {
  const targets = upstreams(config);
  void app.register(replyFrom, { undici: { connections: 64, pipelining: 1, headersTimeout: 15_000, bodyTimeout: 60_000 } });

  app.route({
    method: ["GET", "POST", "PATCH", "DELETE"],
    url: "/v1/*",
    handler: async (request, reply) => {
      const path = pathOf(request);
      const upstream = resolveUpstream(request.method, path);
      if (!upstream) throw pathKnown(path) ? new HttpError("not_found", "Méthode non disponible", { status: 405 }) : new HttpError("not_found", "Route inconnue");
      const contentType = request.headers["content-type"];
      return reply.from(`${targets[upstream]}${request.raw.url ?? path}`, {
        // Corps JSON relayé octet pour octet (sans `contentType`, reply-from le ré-encoderait).
        ...(typeof request.body === "string" && contentType ? { body: request.body, contentType } : {}),
        rewriteRequestHeaders: (_req, headers) => {
          const out: Record<string, string | string[] | undefined> = { ...headers };
          for (const name of STRIPPED) delete out[name];
          out["x-forwarded-for"] = request.ip;
          out["x-request-id"] = request.id;
          return out;
        },
        onError: (rep, { error }) => {
          request.log.warn({ err: error, upstream }, "service injoignable");
          void rep.status(503).send({ error: "unavailable", message: "Service momentanément indisponible" });
        },
      });
    },
  });
}

/** Relais WebSocket vers le service `live`, après contrôle d'origine (hook global) et du chemin. */
function registerLiveProxy(app: FastifyInstance, config: GatewayConfig) {
  const liveBase = config.LIVE_URL.replace(/\/$/, "").replace(/^http/, "ws");
  void app.register(async (scope) => {
    await scope.register(websocket, { options: { maxPayload: WS_MAX_PAYLOAD } });
    scope.get("/v1/live/*", { websocket: true }, (client, request) => {
      const path = pathOf(request);
      if (!LIVE_PATH.test(path)) {
        client.close(4404, "Quiz introuvable");
        return;
      }
      const upstream = new WebSocket(`${liveBase}${path}`, { headers: { "x-forwarded-for": request.ip, "x-request-id": request.id }, maxPayload: 512 * 1024 });
      const pending: { data: WebSocket.RawData; binary: boolean }[] = [];

      client.on("message", (data: WebSocket.RawData, binary: boolean) => {
        if (upstream.readyState === WebSocket.OPEN) upstream.send(data, { binary });
        else if (pending.length < WS_PENDING_MAX) pending.push({ data, binary });
        else client.close(1008, "Trop de messages");
      });
      upstream.on("open", () => pending.splice(0).forEach((m) => upstream.send(m.data, { binary: m.binary })));
      upstream.on("message", (data: WebSocket.RawData, binary: boolean) => {
        if (client.readyState === WebSocket.OPEN) client.send(data, { binary });
      });
      upstream.on("close", (code: number, reason: Buffer) => {
        if (client.readyState === WebSocket.OPEN) client.close(relayableClose(code), reason.toString("utf8").slice(0, 120));
      });
      upstream.on("error", (error: Error) => {
        request.log.warn({ err: error }, "service live injoignable");
        if (client.readyState === WebSocket.OPEN) client.close(4503, "Service indisponible");
      });
      client.on("close", () => {
        if (upstream.readyState === WebSocket.OPEN || upstream.readyState === WebSocket.CONNECTING) upstream.terminate();
      });
      client.on("error", () => client.terminate());
    });
  });
}

export async function createGateway(config: GatewayConfig): Promise<ServiceHandle> {
  const targets = upstreams(config);
  const app = createService({
    name: "gateway",
    logLevel: config.LOG_LEVEL,
    edge: true,
    bodyLimit: JSON_LIMIT,
    readiness: async () => {
      const checks = [...Object.values(targets), config.LIVE_URL.replace(/\/$/, "")].map(async (base) => {
        const res = await fetch(`${base}/ready`, { signal: AbortSignal.timeout(2_000) });
        if (!res.ok) throw new Error(`${base} indisponible`);
      });
      await Promise.all(checks);
    },
  });
  await registerSecurity(app, config);
  registerBodyParsers(app, config);
  registerLiveProxy(app, config);
  registerProxy(app, config);
  await app.ready();
  return { app, close: () => app.close() };
}
