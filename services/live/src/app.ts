import websocket from "@fastify/websocket";
import type { FastifyBaseLogger, FastifyInstance } from "fastify";
import type { WebSocket } from "ws";
import { LiveSetupSchema, OkResultSchema, type LiveSetup } from "@musikids/contracts/internal";
import { IdSchema } from "@musikids/contracts/staff/common";
import type { Principal } from "@musikids/service-kit/auth";
import { boolEnv, commonEnv, loadEnv, readPem } from "@musikids/service-kit/config";
import { HttpError } from "@musikids/service-kit/errors";
import { InternalClient } from "@musikids/service-kit/internal";
import { JwtVerifier } from "@musikids/service-kit/jwt";
import { createService, type ServiceHandle } from "@musikids/service-kit/server";
import { z } from "zod";
import { LiveEngine, type EngineOptions } from "./engine";

export type LiveConfig = ReturnType<typeof loadLiveConfig>;

export function loadLiveConfig(env: NodeJS.ProcessEnv = process.env) {
  return loadEnv(
    {
      ...commonEnv,
      CLASSROOM_URL: z.url(),
      /** Élèves virtuels pour compléter la classe (démonstration). */
      LIVE_DEMO_BOTS: boolEnv,
      /** Démarrage et enchaînement automatiques quand aucun professeur ne pilote (démonstration). */
      LIVE_AUTOPILOT: boolEnv,
      LIVE_AUTOPILOT_START_MS: z.coerce.number().int().min(0).default(2500),
      LIVE_AUTOPILOT_NEXT_MS: z.coerce.number().int().min(500).default(4000),
    },
    env,
  );
}

/** Message reçu le plus gros accepté (octets) : les messages légitimes font moins de 200 octets, sauf le jeton. */
const MAX_PAYLOAD = 8 * 1024;
const AUTH_TIMEOUT_MS = 5_000;
/** Limite de débit par connexion : au-delà, la connexion est fermée. */
const RATE_WINDOW_MS = 5_000;
const RATE_MAX = 40;
const HEARTBEAT_MS = 30_000;
const IDLE_LOBBY_MS = 10_000;
const IDLE_ANY_MS = 10 * 60_000;
const FINISHED_TTL_MS = 60_000;

/** Codes de fermeture applicatifs (4000-4999). */
const CLOSE = { unauthorized: 4401, forbidden: 4403, notFound: 4404, unavailable: 4503, policy: 1008 } as const;

const AuthMessage = z.object({ type: z.literal("auth"), token: z.string().min(20).max(4096) });
const PingMessage = z.object({ type: z.literal("ping"), id: z.string().min(1).max(64) });
const ControlMessage = z.discriminatedUnion("type", [
  PingMessage,
  z.object({ type: z.literal("command"), command: z.enum(["start", "pause", "resume", "reveal", "skip", "next", "end"]) }),
]);
const ChoiceFields = { questionId: z.string().max(20), choiceId: z.string().max(20) };
const StudentMessage = z.discriminatedUnion("type", [
  PingMessage,
  z.object({ type: z.literal("answer"), ...ChoiceFields }),
  z.object({ type: z.literal("propose"), ...ChoiceFields }),
  z.object({ type: z.literal("react"), questionId: z.string().max(20), text: z.string().max(40) }),
]);

interface Entry {
  engine: LiveEngine;
  idleSince: number | null;
}

/** Registre des moteurs : un par quiz, créé à la première connexion autorisée. */
class Registry {
  private readonly entries = new Map<string, Entry>();
  private readonly options: Omit<EngineOptions, "onStatus">;
  private readonly classroom: InternalClient;
  private readonly log: FastifyBaseLogger;
  private readonly sweeper: ReturnType<typeof setInterval>;

  constructor(classroom: InternalClient, options: Omit<EngineOptions, "onStatus">, log: FastifyBaseLogger) {
    this.classroom = classroom;
    this.options = options;
    this.log = log;
    this.sweeper = setInterval(() => this.sweep(), 2_000);
    this.sweeper.unref();
  }

  setup(quizId: string, requestId: string): Promise<LiveSetup> {
    return this.classroom.get(`/internal/live/${encodeURIComponent(quizId)}/setup`, LiveSetupSchema, requestId);
  }

  engine(quizId: string, setup: LiveSetup): LiveEngine {
    const existing = this.entries.get(quizId);
    if (existing) return existing.engine;
    const engine = new LiveEngine(setup, {
      ...this.options,
      onStatus: (status) => {
        this.classroom.post(`/internal/live/${encodeURIComponent(quizId)}/status`, OkResultSchema, { status }).catch((error: unknown) => {
          this.log.warn({ err: error, quizId }, "statut du quiz non transmis");
        });
      },
    });
    this.entries.set(quizId, { engine, idleSince: null });
    return engine;
  }

  /** Libère les moteurs inutilisés : salle vide, quiz terminé depuis une minute… */
  private sweep() {
    const now = Date.now();
    for (const [quizId, entry] of this.entries) {
      const { engine } = entry;
      entry.idleSince = engine.connections > 0 ? null : (entry.idleSince ?? now);
      const idle = entry.idleSince === null ? 0 : now - entry.idleSince;
      const quiet = engine.phase === "lobby" || engine.phase === "finished";
      const expired = engine.finishedSince !== null && now - engine.finishedSince > FINISHED_TTL_MS;
      if ((quiet && idle > IDLE_LOBBY_MS) || idle > IDLE_ANY_MS || expired) {
        engine.dispose();
        this.entries.delete(quizId);
      }
    }
  }

  close() {
    clearInterval(this.sweeper);
    this.entries.forEach((e) => e.engine.dispose());
    this.entries.clear();
  }
}

function send(socket: WebSocket, payload: object) {
  if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(payload));
}

function parseMessage(raw: unknown): unknown {
  const text = Buffer.isBuffer(raw) ? raw.toString("utf8") : typeof raw === "string" ? raw : null;
  if (text === null) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/**
 * Cycle de vie commun d'une connexion : premier message d'authentification
 * (le jeton n'est jamais dans l'URL), limite de débit, battements de cœur.
 * `onAuth` vérifie les droits et renvoie le gestionnaire des messages suivants.
 */
function session(
  socket: WebSocket,
  verifier: JwtVerifier,
  log: FastifyBaseLogger,
  onAuth: (principal: Principal) => Promise<{ onMessage: (data: unknown) => void; onClose: () => void }>,
) {
  let handler: { onMessage: (data: unknown) => void; onClose: () => void } | null = null;
  let authenticating = false;
  let windowStart = Date.now();
  let count = 0;
  let alive = true;
  const authTimer = setTimeout(() => socket.close(CLOSE.unauthorized, "Authentification attendue"), AUTH_TIMEOUT_MS);
  const heartbeat = setInterval(() => {
    if (!alive) {
      socket.terminate();
      return;
    }
    alive = false;
    socket.ping();
  }, HEARTBEAT_MS);
  socket.on("pong", () => (alive = true));

  socket.on("message", (raw: unknown) => {
    const now = Date.now();
    if (now - windowStart > RATE_WINDOW_MS) {
      windowStart = now;
      count = 0;
    }
    if (++count > RATE_MAX) {
      socket.close(CLOSE.policy, "Trop de messages");
      return;
    }
    const data = parseMessage(raw);
    const ping = PingMessage.safeParse(data);
    if (ping.success) {
      send(socket, { type: "pong", id: ping.data.id, serverTime: Date.now() });
      return;
    }
    if (handler) {
      handler.onMessage(data);
      return;
    }
    if (authenticating) return;
    const auth = AuthMessage.safeParse(data);
    if (!auth.success) {
      socket.close(CLOSE.unauthorized, "Authentification attendue");
      return;
    }
    authenticating = true;
    let principal: Principal;
    try {
      const claims = verifier.verify(auth.data.token);
      principal = { id: claims.sub, role: claims.role, sid: claims.sid, firstName: claims.given_name ?? "", lastName: claims.family_name ?? "", tone: claims.tone ?? "grey" };
    } catch {
      socket.close(CLOSE.unauthorized, "Session expirée");
      return;
    }
    onAuth(principal).then(
      (h) => {
        clearTimeout(authTimer);
        if (socket.readyState !== socket.OPEN) {
          h.onClose();
          return;
        }
        handler = h;
      },
      (error: unknown) => {
        const status = error instanceof HttpError ? error.status : 500;
        if (status >= 500) log.warn({ err: error }, "connexion temps réel refusée");
        const code = status === 403 ? CLOSE.forbidden : status === 404 ? CLOSE.notFound : CLOSE.unavailable;
        socket.close(code, status === 403 ? "Accès refusé" : status === 404 ? "Quiz introuvable" : "Service indisponible");
      },
    );
  });

  socket.on("close", () => {
    clearTimeout(authTimer);
    clearInterval(heartbeat);
    handler?.onClose();
    handler = null;
  });
  socket.on("error", () => socket.terminate());
}

function quizIdOf(params: unknown): string | null {
  const parsed = z.object({ quizId: IdSchema }).safeParse(params);
  return parsed.success ? parsed.data.quizId : null;
}

function registerRoutes(app: FastifyInstance, registry: Registry, verifier: JwtVerifier) {
  /** Écran du professeur : pilotage (`control`) ou projection en lecture seule (`screen`). */
  for (const channel of ["control", "screen"] as const) {
    app.get(`/v1/live/:quizId/${channel}`, { websocket: true }, (socket, request) => {
      const quizId = quizIdOf(request.params);
      if (!quizId) {
        socket.close(CLOSE.notFound, "Quiz introuvable");
        return;
      }
      session(socket, verifier, request.log, async (principal) => {
        if (principal.role !== "teacher") throw new HttpError("forbidden", "Accès réservé");
        const setup = await registry.setup(quizId, request.id);
        if (setup.teacherId !== principal.id) throw new HttpError("forbidden", "Accès réservé");
        const engine = registry.engine(quizId, setup);
        const unsubscribe = engine.subscribeStaff((state) => send(socket, { type: "state", state }), channel === "control");
        return {
          onMessage: (data) => {
            const message = ControlMessage.safeParse(data);
            if (!message.success || message.data.type !== "command" || channel !== "control") return;
            engine.command(message.data.command);
          },
          onClose: unsubscribe,
        };
      });
    });
  }

  /** Élève : salle d'attente, questions, salon d'équipe. */
  app.get("/v1/live/:quizId", { websocket: true }, (socket, request) => {
    const quizId = quizIdOf(request.params);
    if (!quizId) {
      socket.close(CLOSE.notFound, "Quiz introuvable");
      return;
    }
    session(socket, verifier, request.log, async (principal) => {
      if (principal.role !== "student") throw new HttpError("forbidden", "Accès réservé");
      const setup = await registry.setup(quizId, request.id);
      if (!["open", "live"].includes(setup.quiz.status)) throw new HttpError("forbidden", "Le quiz n'est pas ouvert");
      if (!setup.players.some((p) => p.id === principal.id)) throw new HttpError("forbidden", "Tu ne participes pas à ce quiz");
      const engine = registry.engine(quizId, setup);
      if (!engine.hasPlayer(principal.id)) throw new HttpError("forbidden", "Tu ne participes pas à ce quiz");
      const leave = engine.joinStudent(principal.id, (event) => send(socket, event));
      return {
        onMessage: (data) => {
          const message = StudentMessage.safeParse(data);
          if (!message.success) return;
          const m = message.data;
          if (m.type === "answer") engine.answer(principal.id, m.questionId, m.choiceId);
          else if (m.type === "propose") engine.propose(principal.id, m.questionId, m.choiceId);
          else if (m.type === "react") engine.react(principal.id, m.questionId, m.text);
        },
        onClose: leave,
      };
    });
  });
}

export async function createLiveService(config: LiveConfig): Promise<ServiceHandle> {
  const app = createService({ name: "live", logLevel: config.LOG_LEVEL });
  await app.register(websocket, { options: { maxPayload: MAX_PAYLOAD } });
  const registry = new Registry(
    new InternalClient(config.CLASSROOM_URL, config.INTERNAL_TOKEN, "classroom"),
    { demoBots: config.LIVE_DEMO_BOTS, autopilot: config.LIVE_AUTOPILOT, autopilotStartMs: config.LIVE_AUTOPILOT_START_MS, autopilotNextMs: config.LIVE_AUTOPILOT_NEXT_MS },
    app.log,
  );
  registerRoutes(app, registry, new JwtVerifier(readPem(config.JWT_PUBLIC_KEY)));
  return {
    app,
    close: async () => {
      registry.close();
      await app.close();
    },
  };
}
