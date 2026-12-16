/**
 * Erreurs métier des microservices. Le code est celui qu'attendent les
 * clients (`toApiError` des deux applications) ; le statut HTTP en découle.
 */
export type ErrorCode =
  | "invalid_credentials"
  | "invalid_code"
  | "locked"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "validation"
  | "payload_too_large"
  | "server"
  | "unavailable";

const STATUS: Record<ErrorCode, number> = {
  invalid_credentials: 401,
  invalid_code: 400,
  locked: 423,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
  validation: 422,
  payload_too_large: 413,
  server: 500,
  unavailable: 503,
};

export interface ErrorExtra {
  remainingAttempts?: number;
  retryAfterMs?: number;
  /** Statut imposé : `invalid_credentials` en cours de session répond 400, pas 401. */
  status?: number;
}

export class HttpError extends Error {
  readonly code: ErrorCode;
  readonly extra: ErrorExtra;

  constructor(code: ErrorCode, message: string, extra: ErrorExtra = {}) {
    super(message);
    this.name = "HttpError";
    this.code = code;
    this.extra = extra;
  }

  get status(): number {
    return this.extra.status ?? STATUS[this.code];
  }
}

export function codeForStatus(status: number): ErrorCode {
  const found = (Object.entries(STATUS) as [ErrorCode, number][]).find(([code, s]) => s === status && code !== "invalid_credentials");
  return found?.[0] ?? "server";
}

/**
 * Une ressource d'un autre enseignant répond « introuvable », pas
 * « interdit » : on ne révèle pas son existence.
 */
export function notFound(what = "Élément"): never {
  throw new HttpError("not_found", `${what} introuvable`);
}
