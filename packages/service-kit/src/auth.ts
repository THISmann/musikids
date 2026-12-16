import { createHash, timingSafeEqual } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { HttpError } from "./errors";
import type { JwtVerifier, PrincipalRole } from "./jwt";

/** Utilisateur authentifié d'une requête, tiré du jeton d'accès. */
export interface Principal {
  id: string;
  role: PrincipalRole;
  /** Identifiant de session (famille de jetons de rafraîchissement). */
  sid: string;
  firstName: string;
  lastName: string;
  tone: string;
}

export function bearerToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (typeof header !== "string") return null;
  const match = /^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(header);
  return match?.[1] ?? null;
}

/**
 * Vérifie le jeton et le rôle. Sans jeton valide : 401 (le client tente un
 * rafraîchissement) ; rôle non autorisé : 403.
 */
export function authenticate(verifier: JwtVerifier, request: FastifyRequest, roles?: readonly string[]): Principal {
  const token = bearerToken(request);
  if (!token) throw new HttpError("unauthorized", "Session expirée");
  const claims = verifier.verify(token);
  if (roles && !roles.includes(claims.role)) throw new HttpError("forbidden", "Accès réservé");
  return {
    id: claims.sub,
    role: claims.role,
    sid: claims.sid,
    firstName: claims.given_name ?? "",
    lastName: claims.family_name ?? "",
    tone: claims.tone ?? "grey",
  };
}

export function shortName(user: Pick<Principal, "firstName" | "lastName">): string {
  return `${user.firstName} ${user.lastName.charAt(0)}.`;
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Comparaison à temps constant (sur les empreintes, donc à longueur égale). */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

/**
 * Routes internes (`/internal/*`) : réservées aux autres services, avec le
 * secret partagé `x-internal-token`. La passerelle ne les expose jamais.
 */
export function guardInternal(app: FastifyInstance, token: string): void {
  app.addHook("onRequest", async (request) => {
    const given = request.headers["x-internal-token"];
    if (typeof given !== "string" || !safeEqual(given, token)) throw new HttpError("forbidden", "Accès réservé aux services");
  });
}
