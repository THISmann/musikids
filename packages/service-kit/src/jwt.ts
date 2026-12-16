import { createPrivateKey, createPublicKey, randomUUID, sign, verify, type KeyObject } from "node:crypto";
import { z } from "zod";
import { HttpError } from "./errors";

/**
 * Jetons d'accès JWT signés en Ed25519 (EdDSA).
 *
 * - Seul le service `identity` détient la clé privée ; les autres services
 *   vérifient avec la clé publique, sans appel réseau.
 * - L'algorithme est imposé à la vérification (pas de `alg: none`, pas de
 *   confusion HS256/clé publique) ; émetteur, audience et expiration sont
 *   contrôlés, avec 30 s de tolérance d'horloge.
 * - Durée de vie courte (10 min) : la révocation passe par le refus de
 *   rafraîchir, côté `identity`.
 */
export const JWT_ISSUER = "musikids-identity";
export const JWT_AUDIENCE = "musikids-api";
const CLOCK_TOLERANCE_S = 30;
const MAX_TOKEN_LENGTH = 4096;

export const RoleSchema = z.enum(["teacher", "admin", "student"]);
export type PrincipalRole = z.infer<typeof RoleSchema>;

const ClaimsSchema = z.object({
  iss: z.literal(JWT_ISSUER),
  aud: z.literal(JWT_AUDIENCE),
  sub: z.string().regex(/^[a-z0-9-]{1,60}$/),
  role: RoleSchema,
  sid: z.string().min(8).max(80),
  iat: z.number().int(),
  exp: z.number().int(),
  jti: z.string().max(80),
  given_name: z.string().max(60).optional(),
  family_name: z.string().max(60).optional(),
  tone: z.string().max(20).optional(),
});
export type AccessClaims = z.infer<typeof ClaimsSchema>;

export interface TokenSubject {
  sub: string;
  role: PrincipalRole;
  sid: string;
  given_name?: string;
  family_name?: string;
  tone?: string;
}

function b64url(data: Buffer | string): string {
  return Buffer.from(data).toString("base64url");
}

export class JwtSigner {
  private readonly key: KeyObject;

  constructor(privatePem: string) {
    this.key = createPrivateKey(privatePem);
    if (this.key.asymmetricKeyType !== "ed25519") throw new Error("JWT_PRIVATE_KEY doit être une clé Ed25519");
  }

  sign(subject: TokenSubject, ttlSeconds: number, nowMs = Date.now()): { token: string; expiresAt: number } {
    const iat = Math.floor(nowMs / 1000);
    const exp = iat + ttlSeconds;
    const header = b64url(JSON.stringify({ alg: "EdDSA", typ: "JWT" }));
    const payload = b64url(JSON.stringify({ ...subject, iss: JWT_ISSUER, aud: JWT_AUDIENCE, iat, exp, jti: randomUUID() }));
    const signature = sign(null, Buffer.from(`${header}.${payload}`), this.key);
    return { token: `${header}.${payload}.${b64url(signature)}`, expiresAt: exp * 1000 };
  }
}

export class JwtVerifier {
  private readonly key: KeyObject;

  constructor(publicPem: string) {
    this.key = createPublicKey(publicPem);
    if (this.key.asymmetricKeyType !== "ed25519") throw new Error("JWT_PUBLIC_KEY doit être une clé Ed25519");
  }

  verify(token: string, nowMs = Date.now()): AccessClaims {
    const invalid = () => new HttpError("unauthorized", "Session expirée");
    if (token.length > MAX_TOKEN_LENGTH) throw invalid();
    const parts = token.split(".");
    if (parts.length !== 3) throw invalid();
    const [h, p, s] = parts as [string, string, string];
    let header: unknown;
    let payload: unknown;
    try {
      header = JSON.parse(Buffer.from(h, "base64url").toString("utf8"));
      payload = JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
    } catch {
      throw invalid();
    }
    const head = header as { alg?: unknown; typ?: unknown };
    if (head.alg !== "EdDSA" || head.typ !== "JWT") throw invalid();
    if (!verify(null, Buffer.from(`${h}.${p}`), this.key, Buffer.from(s, "base64url"))) throw invalid();
    const claims = ClaimsSchema.safeParse(payload);
    if (!claims.success) throw invalid();
    const now = Math.floor(nowMs / 1000);
    if (claims.data.exp + CLOCK_TOLERANCE_S < now || claims.data.iat - CLOCK_TOLERANCE_S > now) throw invalid();
    return claims.data;
  }
}
