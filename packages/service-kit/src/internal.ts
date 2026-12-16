import type { z } from "zod";
import { HttpError, type ErrorCode } from "./errors";

/** Erreurs métier d'un autre service relayées telles quelles à l'appelant. */
const PASS_THROUGH: Partial<Record<number, ErrorCode>> = { 403: "forbidden", 404: "not_found", 409: "conflict", 422: "validation" };

/**
 * Client des routes internes d'un autre service : secret partagé, délai
 * maximal, réponse validée par zod. Une panne devient un 503 propre.
 */
export class InternalClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly service: string;
  private readonly timeoutMs: number;

  constructor(baseUrl: string, token: string, service: string, timeoutMs = 5_000) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.token = token;
    this.service = service;
    this.timeoutMs = timeoutMs;
  }

  async call<T extends z.ZodType>(method: "GET" | "POST", path: string, schema: T, body?: unknown, requestId?: string): Promise<z.output<T>> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: {
          accept: "application/json",
          "x-internal-token": this.token,
          ...(body !== undefined ? { "content-type": "application/json" } : {}),
          ...(requestId ? { "x-request-id": requestId } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : null,
        redirect: "error",
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw new HttpError("unavailable", `Service ${this.service} indisponible`);
    }
    const data = (await response.json().catch(() => null)) as unknown;
    if (!response.ok) {
      const code = PASS_THROUGH[response.status];
      const message = typeof (data as { message?: unknown } | null)?.message === "string" ? (data as { message: string }).message : "";
      if (code) throw new HttpError(code, message || "Requête refusée");
      throw new HttpError("unavailable", `Service ${this.service} indisponible`);
    }
    const parsed = schema.safeParse(data);
    if (!parsed.success) throw new HttpError("unavailable", `Réponse inattendue du service ${this.service}`);
    return parsed.data;
  }

  get<T extends z.ZodType>(path: string, schema: T, requestId?: string) {
    return this.call("GET", path, schema, undefined, requestId);
  }

  post<T extends z.ZodType>(path: string, schema: T, body: unknown = {}, requestId?: string) {
    return this.call("POST", path, schema, body, requestId);
  }
}
