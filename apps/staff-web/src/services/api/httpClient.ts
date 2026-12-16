import { z } from "../../config/zod";
import { ApiError, type ApiClient, type ApiErrorCode, type LiveControl } from "./ApiClient";
import { LoginResultSchema, SessionSchema, type LoginRequest, type Session, type TwoFactorRequest } from "./contracts/auth";
import { LiveStateSchema, type LiveCommand, type LiveState } from "./contracts/quiz";
import { endpoints, type EndpointInput, type EndpointName, type EndpointOutput } from "./endpoints";

const TIMEOUT_MS = 15_000;

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  auth?: boolean;
}

/**
 * Client de la vraie API.
 *
 * - Le jeton d'accès (courte durée) reste en mémoire, jamais dans le
 *   stockage du navigateur : un script injecté ne pourrait pas le relire.
 * - Le jeton de rafraîchissement est un cookie `HttpOnly; Secure;
 *   SameSite=Strict` posé par l'API : le JavaScript n'y a pas accès.
 * - Toutes les réponses sont validées par zod ; les chemins sont construits
 *   avec `encodeURIComponent` à partir de la table `endpoints`.
 */
export class HttpApiClient implements ApiClient {
  private readonly baseUrl: string;
  private readonly liveUrl: string;
  private accessToken: string | null = null;
  private refreshing: Promise<Session | null> | null = null;

  constructor(baseUrl: string, liveUrl: string) {
    this.baseUrl = baseUrl;
    this.liveUrl = liveUrl;
  }

  private async request<T>(path: string, schema: z.ZodType<T>, options: RequestOptions = {}, retry = true): Promise<T> {
    const headers: Record<string, string> = { Accept: "application/json", "X-Requested-With": "musikids-staff" };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    if (options.auth !== false && this.accessToken) headers.Authorization = `Bearer ${this.accessToken}`;

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method: options.method ?? "GET",
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : null,
        credentials: "include",
        mode: "cors",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new ApiError("network", "Pas de connexion au serveur");
    }

    if (response.status === 401 && retry && options.auth !== false) {
      const session = await this.restoreSession();
      if (session) return this.request(path, schema, options, false);
    }
    if (!response.ok) throw await toApiError(response);
    if (response.status === 204) return schema.parse({ ok: true });

    const parsed = schema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new ApiError("validation", "Réponse du serveur inattendue");
    return parsed.data;
  }

  private keep(session: Session): Session {
    this.accessToken = session.accessToken;
    return session;
  }

  async login(request: LoginRequest) {
    const result = await this.request("/v1/auth/staff", LoginResultSchema, { method: "POST", body: request, auth: false });
    if (result.status === "ok") this.keep(result.session);
    return result;
  }

  async verifyTwoFactor(request: TwoFactorRequest) {
    return this.keep(await this.request("/v1/auth/staff/2fa", SessionSchema, { method: "POST", body: request, auth: false }));
  }

  restoreSession(): Promise<Session | null> {
    // Un seul rafraîchissement à la fois, même si plusieurs requêtes échouent.
    this.refreshing ??= this.request("/v1/auth/refresh", SessionSchema, { method: "POST", auth: false }, false)
      .then((s) => this.keep(s))
      .catch(() => {
        this.accessToken = null;
        return null;
      })
      .finally(() => {
        this.refreshing = null;
      });
    return this.refreshing;
  }

  async logout() {
    try {
      await this.request("/v1/auth/logout", z.unknown(), { method: "POST" }, false);
    } finally {
      this.accessToken = null;
    }
  }

  async requestPasswordReset(email: string) {
    await this.request("/v1/auth/password-reset", z.unknown(), { method: "POST", body: { email }, auth: false });
  }

  call<K extends EndpointName>(name: K, input: EndpointInput<K>): Promise<EndpointOutput<K>> {
    const def = endpoints[name];
    const source = input as Record<string, unknown>;
    const inPath = new Set<string>();
    const path = def.path.replace(/:([a-zA-Z]+)/g, (_, key: string) => {
      const value = source[key];
      inPath.add(key);
      if (typeof value !== "string") throw new ApiError("validation", `Paramètre manquant : ${key}`);
      return encodeURIComponent(value);
    });
    const fields = Object.entries(source).filter(([key]) => !inPath.has(key));
    const schema = def.output as unknown as z.ZodType<EndpointOutput<K>>;
    if (def.method === "GET") {
      const query = new URLSearchParams();
      for (const [key, value] of fields) {
        if (value !== undefined) query.set(key, typeof value === "string" ? value : JSON.stringify(value));
      }
      const qs = query.toString();
      return this.request(qs ? `${path}?${qs}` : path, schema);
    }
    return this.request(path, schema, { method: def.method, body: input });
  }

  openLiveControl(quizId: string, role: "pilot" | "screen" = "pilot"): LiveControl {
    const channel = role === "pilot" ? "control" : "screen";
    return new WebSocketLiveControl(`${this.liveUrl}/v1/live/${encodeURIComponent(quizId)}/${channel}`, this.accessToken ?? "");
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => ({}))) as { error?: string; message?: string; remainingAttempts?: number };
  const retryAfter = Number(response.headers.get("Retry-After"));
  const extra = {
    ...(typeof body.remainingAttempts === "number" ? { remainingAttempts: body.remainingAttempts } : {}),
    ...(retryAfter > 0 ? { retryAfterMs: retryAfter * 1000 } : {}),
  };
  const byStatus: Record<number, ApiErrorCode> = {
    401: "unauthorized",
    403: "forbidden",
    404: "not_found",
    409: "conflict",
    422: "validation",
    423: "locked",
    429: "rate_limited",
  };
  const known: ApiErrorCode[] = ["invalid_credentials", "invalid_code"];
  const code = known.find((c) => c === body.error) ?? byStatus[response.status] ?? "server";
  const message = typeof body.message === "string" ? body.message.slice(0, 200) : "";
  return new ApiError(code, message, extra);
}

/**
 * Canal temps réel du professeur. Le jeton est envoyé dans le premier
 * message, pas dans l'URL (les URL finissent dans les journaux).
 */
class WebSocketLiveControl implements LiveControl {
  private readonly socket: WebSocket;
  private readonly listeners = new Set<(state: LiveState) => void>();
  private readonly pending = new Map<string, (serverTime: number) => void>();

  constructor(url: string, token: string) {
    this.socket = new WebSocket(url);
    this.socket.addEventListener("open", () => this.raw({ type: "auth", token }));
    this.socket.addEventListener("message", (message: MessageEvent<unknown>) => {
      if (typeof message.data !== "string" || message.data.length > 256_000) return;
      let data: unknown;
      try {
        data = JSON.parse(message.data);
      } catch {
        return;
      }
      const pong = z.object({ type: z.literal("pong"), id: z.string(), serverTime: z.number() }).safeParse(data);
      if (pong.success) {
        this.pending.get(pong.data.id)?.(pong.data.serverTime);
        this.pending.delete(pong.data.id);
        return;
      }
      const state = z.object({ type: z.literal("state"), state: LiveStateSchema }).safeParse(data);
      if (state.success) this.listeners.forEach((l) => l(state.data.state));
    });
  }

  private raw(payload: object) {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(payload));
  }

  onState(listener: (state: LiveState) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  ping() {
    const id = crypto.randomUUID();
    return new Promise<number>((resolve, reject) => {
      this.pending.set(id, resolve);
      this.raw({ type: "ping", id });
      setTimeout(() => {
        if (this.pending.delete(id)) reject(new ApiError("network", "Pas de réponse"));
      }, 3000);
    });
  }

  send(command: LiveCommand) {
    this.raw({ type: "command", command });
  }

  close() {
    this.listeners.clear();
    this.socket.close();
  }
}
