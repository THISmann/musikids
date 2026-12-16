import { z } from "../../config/zod";
import { StudentOrchestraListSchema, StudentOrchestraPartSchema, TakeSchema, type TakeMeta } from "@musikids/contracts/orchestra";
import { ArrangementListSchema } from "@musikids/contracts/arrangements";
import { DailyStateSchema, type ActivityRequest } from "@musikids/contracts/practice";
import { ScoreSchema, ScoreSummariesSchema } from "@musikids/contracts/student/scores";
import { ApiError, type ApiClient, type ApiErrorCode, type LiveChannel } from "./ApiClient";
import {
  ClassroomsSchema,
  CurriculumSchema,
  LiveEventSchema,
  LookupSchema,
  NotificationsSchema,
  ProfileSchema,
  SessionSchema,
  StepProgressSchema,
  WorkshopsSchema,
  type LiveEvent,
  type LoginRequest,
  type Session,
  type SettingsPatch,
  type SignupRequest,
  type Submission,
} from "./contracts";

const TIMEOUT_MS = 15_000;
const DOWNLOAD_TIMEOUT_MS = 180_000;

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH";
  body?: unknown;
  form?: FormData;
  auth?: boolean;
}

/**
 * Client de la vraie API.
 *
 * - Le jeton d'accès (courte durée) reste en mémoire, jamais dans le
 *   localStorage : un script injecté ne pourrait pas le lire après coup.
 * - Le jeton de rafraîchissement est un cookie `HttpOnly; Secure;
 *   SameSite=Strict` posé par l'API : le JavaScript n'y a pas accès.
 * - Toutes les réponses sont validées par zod.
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
    const headers: Record<string, string> = { Accept: "application/json" };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    if (options.auth !== false && this.accessToken) headers.Authorization = `Bearer ${this.accessToken}`;

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method: options.method ?? "GET",
        headers,
        body: options.form ?? (options.body !== undefined ? JSON.stringify(options.body) : null),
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
    if (response.status === 204) return schema.parse(undefined);

    const parsed = schema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new ApiError("validation", "Réponse du serveur inattendue");
    return parsed.data;
  }

  private keep(session: Session): Session {
    this.accessToken = session.accessToken;
    return session;
  }

  async lookupStudent(code: string) {
    try {
      return await this.request(`/v1/students/lookup?code=${encodeURIComponent(code)}`, LookupSchema, { auth: false });
    } catch (error) {
      if (error instanceof ApiError && error.code === "not_found") return null;
      throw error;
    }
  }

  async login(request: LoginRequest) {
    return this.keep(await this.request("/v1/auth/student", SessionSchema, { method: "POST", body: request, auth: false }));
  }

  async signup(request: SignupRequest) {
    return this.keep(await this.request("/v1/students", SessionSchema, { method: "POST", body: request, auth: false }));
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

  async requestParentHelp(code: string) {
    await this.request("/v1/auth/parent-help", z.unknown(), { method: "POST", body: { code }, auth: false });
  }

  updateSettings(patch: SettingsPatch) {
    return this.request("/v1/me", ProfileSchema, { method: "PATCH", body: patch });
  }

  getCurriculum() {
    return this.request("/v1/curriculum", CurriculumSchema);
  }

  getWorkshops() {
    return this.request("/v1/workshops", WorkshopsSchema);
  }

  getScores() {
    return this.request("/v1/scores", ScoreSummariesSchema);
  }

  getScore(scoreId: string) {
    return this.request(`/v1/scores/${encodeURIComponent(scoreId)}`, ScoreSchema);
  }

  getProgress() {
    return this.request("/v1/me/progress", z.array(StepProgressSchema));
  }

  saveStepResult(stepId: string, score: number) {
    return this.request(`/v1/me/progress/${encodeURIComponent(stepId)}`, StepProgressSchema, {
      method: "POST",
      body: { score },
    });
  }

  getClasses() {
    return this.request("/v1/me/classes", ClassroomsSchema);
  }

  getNotifications() {
    return this.request("/v1/me/notifications", NotificationsSchema);
  }

  async submitHomework(submission: Submission, recording?: Blob) {
    const path = `/v1/me/homework/${encodeURIComponent(submission.homeworkId)}/submission`;
    if (recording) {
      const form = new FormData();
      form.set("meta", JSON.stringify(submission));
      form.set("audio", recording, "recording.webm");
      await this.request(path, z.unknown(), { method: "POST", form });
    } else {
      await this.request(path, z.unknown(), { method: "POST", body: submission });
    }
  }

  getOrchestra() {
    return this.request("/v1/me/orchestra", StudentOrchestraListSchema);
  }

  getOrchestraPart(scoreId: string) {
    return this.request(`/v1/me/orchestra/${encodeURIComponent(scoreId)}`, StudentOrchestraPartSchema);
  }

  submitOrchestraTake(scoreId: string, meta: TakeMeta, recording: Blob) {
    const form = new FormData();
    form.set("meta", JSON.stringify(meta));
    form.set("audio", recording, "prise.webm");
    return this.request(`/v1/me/orchestra/${encodeURIComponent(scoreId)}/takes`, TakeSchema, { method: "POST", form });
  }

  /** Audio d'une prise : réponse binaire, avec le même jeton que les autres appels. */
  getOrchestraTakeAudio(scoreId: string, takeId: string): Promise<Blob> {
    return this.getBlob(`/v1/me/orchestra/${encodeURIComponent(scoreId)}/takes/${encodeURIComponent(takeId)}/audio`, TIMEOUT_MS);
  }

  getDaily(day: string) {
    return this.request(`/v1/me/daily?day=${encodeURIComponent(day)}`, DailyStateSchema);
  }

  reportActivity(activity: ActivityRequest) {
    return this.request("/v1/me/activity", DailyStateSchema, { method: "POST", body: activity });
  }

  getArrangements() {
    return this.request("/v1/arrangements", ArrangementListSchema);
  }

  downloadArrangement(arrangementId: string, partKey?: string): Promise<Blob> {
    const base = `/v1/arrangements/${encodeURIComponent(arrangementId)}/zip`;
    return this.getBlob(partKey ? `${base}/${encodeURIComponent(partKey)}` : base, DOWNLOAD_TIMEOUT_MS);
  }

  downloadArrangementFile(arrangementId: string, fileId: string): Promise<Blob> {
    return this.getBlob(`/v1/arrangements/${encodeURIComponent(arrangementId)}/files/${encodeURIComponent(fileId)}`, DOWNLOAD_TIMEOUT_MS);
  }

  /** Réponse binaire (audio, archive), avec le même jeton que les autres appels. */
  private async getBlob(path: string, timeoutMs: number, retry = true): Promise<Blob> {
    const headers: Record<string, string> = {};
    if (this.accessToken) headers.Authorization = `Bearer ${this.accessToken}`;
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        headers,
        credentials: "include",
        mode: "cors",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new ApiError("network", "Pas de connexion au serveur");
    }
    if (response.status === 401 && retry && (await this.restoreSession())) return this.getBlob(path, timeoutMs, false);
    if (!response.ok) throw await toApiError(response);
    return response.blob();
  }

  openLiveQuiz(quizId: string): LiveChannel {
    return new WebSocketLiveChannel(`${this.liveUrl}/v1/live/${encodeURIComponent(quizId)}`, this.accessToken ?? "");
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => ({}))) as { error?: string; remainingAttempts?: number };
  const retryAfter = Number(response.headers.get("Retry-After"));
  const extra = {
    ...(typeof body.remainingAttempts === "number" ? { remainingAttempts: body.remainingAttempts } : {}),
    ...(retryAfter > 0 ? { retryAfterMs: retryAfter * 1000 } : {}),
  };
  const byStatus: Record<number, ApiErrorCode> = { 401: "unauthorized", 404: "not_found", 422: "validation", 423: "locked", 429: "rate_limited" };
  const code: ApiErrorCode = body.error === "invalid_credentials" ? "invalid_credentials" : (byStatus[response.status] ?? "server");
  return new ApiError(code, `Erreur ${response.status}`, extra);
}

/**
 * Canal temps réel. Le jeton est envoyé dans le premier message, pas dans
 * l'URL (les URL finissent dans les journaux des serveurs).
 */
class WebSocketLiveChannel implements LiveChannel {
  private readonly socket: WebSocket;
  private readonly listeners = new Set<(event: LiveEvent) => void>();
  private readonly pending = new Map<string, (serverTime: number) => void>();

  constructor(url: string, token: string) {
    this.socket = new WebSocket(url);
    this.socket.addEventListener("open", () => this.send({ type: "auth", token }));
    this.socket.addEventListener("message", (message: MessageEvent<unknown>) => {
      if (typeof message.data !== "string" || message.data.length > 64_000) return;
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
      const event = LiveEventSchema.safeParse(data);
      if (event.success) this.listeners.forEach((l) => l(event.data));
    });
  }

  private send(payload: object) {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(payload));
  }

  onEvent(listener: (event: LiveEvent) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  ping() {
    const id = crypto.randomUUID();
    return new Promise<number>((resolve, reject) => {
      this.pending.set(id, resolve);
      this.send({ type: "ping", id });
      setTimeout(() => {
        if (this.pending.delete(id)) reject(new ApiError("network", "Pas de réponse"));
      }, 3000);
    });
  }

  answer(questionId: string, choiceId: string) {
    this.send({ type: "answer", questionId, choiceId });
  }

  propose(questionId: string, choiceId: string) {
    this.send({ type: "propose", questionId, choiceId });
  }

  react(questionId: string, text: string) {
    this.send({ type: "react", questionId, text });
  }

  close() {
    this.listeners.clear();
    this.socket.close();
  }
}
