import { timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { tx, type Pool, type PoolClient, type Queryable } from "@musikids/service-kit/db";
import { HttpError } from "@musikids/service-kit/errors";
import { newId, randomToken } from "@musikids/service-kit/ids";
import type { JwtSigner, TokenSubject } from "@musikids/service-kit/jwt";
import { sha256 } from "./crypto";

/**
 * Sessions longues par jeton de rafraîchissement :
 *
 * - cookie `HttpOnly; Secure; SameSite=Strict; Path=/v1/auth`, illisible
 *   par le JavaScript et envoyé aux seules routes d'authentification ;
 * - un cookie par public (`mk_staff_rt`, `mk_student_rt`), choisi d'après
 *   l'origine de l'application : les deux espaces ne se mélangent pas ;
 * - jeton `identifiant.secret`, seul le SHA-256 du secret est stocké ;
 * - rotation à chaque usage ; la réutilisation d'un jeton déjà tourné
 *   (vol probable) révoque toute la famille, sauf dans une fenêtre de
 *   2 s qui absorbe deux onglets rafraîchissant au même instant (assez
 *   courte pour qu'un cookie volé ne puisse pas en profiter).
 */
export type Audience = "staff" | "student";
export const COOKIE_NAMES: Record<Audience, string> = { staff: "mk_staff_rt", student: "mk_student_rt" };
const COOKIE_PATH = "/v1/auth";
const REUSE_GRACE_MS = 2_000;

export const STAFF_REMEMBER_MS = 30 * 86_400_000;
export const STAFF_SESSION_MS = 12 * 3_600_000;
export const STUDENT_SESSION_MS = 30 * 86_400_000;

export interface SessionSubject {
  kind: Audience;
  id: string;
}

interface SessionDb {
  id: string;
  family: string;
  subject_kind: Audience;
  subject_id: string;
  token_hash: Buffer;
  remember: boolean;
  expires_at: number;
  rotated_at: number | null;
  revoked_at: number | null;
}

export interface SessionOptions {
  staffOrigins: readonly string[];
  studentOrigins: readonly string[];
  cookieSecure: boolean;
  accessTtlS: number;
}

export class Sessions {
  private readonly pool: Pool;
  private readonly signer: JwtSigner;
  private readonly options: SessionOptions;

  constructor(pool: Pool, signer: JwtSigner, options: SessionOptions) {
    this.pool = pool;
    this.signer = signer;
    this.options = options;
  }

  /** Public de la requête d'après son origine ; inconnue : refusée. */
  audienceOf(request: FastifyRequest): Audience {
    const origin = request.headers.origin;
    if (typeof origin === "string") {
      if (this.options.staffOrigins.includes(origin)) return "staff";
      if (this.options.studentOrigins.includes(origin)) return "student";
    }
    throw new HttpError("forbidden", "Origine non autorisée");
  }

  accessToken(subject: TokenSubject): { accessToken: string; expiresAt: number } {
    const { token, expiresAt } = this.signer.sign(subject, this.options.accessTtlS);
    return { accessToken: token, expiresAt };
  }

  /** Ouvre une session (nouvelle famille) et pose le cookie. */
  async open(db: Queryable, reply: FastifyReply, subject: SessionSubject, remember: boolean): Promise<string> {
    const family = newId("sf");
    const ttl = subject.kind === "student" ? STUDENT_SESSION_MS : remember ? STAFF_REMEMBER_MS : STAFF_SESSION_MS;
    const token = await this.insert(db, family, subject, remember, Date.now() + ttl);
    this.setCookie(reply, subject.kind, token, remember || subject.kind === "student" ? ttl : null);
    return family;
  }

  private async insert(db: Queryable, family: string, subject: SessionSubject, remember: boolean, expiresAt: number): Promise<string> {
    const id = newId("rt");
    const secret = randomToken(32);
    await db.query(
      "INSERT INTO sessions (id, family, subject_kind, subject_id, token_hash, remember, created_at, expires_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
      [id, family, subject.kind, subject.id, sha256(secret), remember, Date.now(), expiresAt],
    );
    return `${id}.${secret}`;
  }

  private setCookie(reply: FastifyReply, audience: Audience, value: string, maxAgeMs: number | null) {
    void reply.setCookie(COOKIE_NAMES[audience], value, {
      httpOnly: true,
      secure: this.options.cookieSecure,
      sameSite: "strict",
      path: COOKIE_PATH,
      ...(maxAgeMs !== null ? { maxAge: Math.floor(maxAgeMs / 1000) } : {}),
    });
  }

  clearCookie(reply: FastifyReply, audience: Audience) {
    void reply.clearCookie(COOKIE_NAMES[audience], { path: COOKIE_PATH, httpOnly: true, secure: this.options.cookieSecure, sameSite: "strict" });
  }

  private readCookie(request: FastifyRequest, audience: Audience): { id: string; secret: string } | null {
    const raw = request.cookies[COOKIE_NAMES[audience]];
    const match = typeof raw === "string" ? /^(rt-[0-9a-f]{12})\.([A-Za-z0-9_-]{43})$/.exec(raw) : null;
    return match ? { id: match[1] as string, secret: match[2] as string } : null;
  }

  /**
   * Fait tourner le jeton du cookie. Renvoie le sujet et la famille, ou
   * `null` (cookie absent, expiré, révoqué ou réutilisé).
   */
  async rotate(request: FastifyRequest, reply: FastifyReply, audience: Audience, isActive: (client: PoolClient, subject: SessionSubject) => Promise<boolean>): Promise<{ subject: SessionSubject; family: string } | null> {
    const cookie = this.readCookie(request, audience);
    if (!cookie) return null;
    const outcome = await tx(this.pool, async (client) => {
      const res = await client.query<SessionDb>("SELECT * FROM sessions WHERE id = $1 FOR UPDATE", [cookie.id]);
      const row = res.rows[0];
      const now = Date.now();
      if (!row || row.subject_kind !== audience || row.revoked_at !== null || row.expires_at < now) return null;
      const given = sha256(cookie.secret);
      if (given.length !== row.token_hash.length || !timingSafeEqual(given, row.token_hash)) return null;
      if (row.rotated_at !== null && now - row.rotated_at > REUSE_GRACE_MS) {
        await this.revokeFamily(client, row.family);
        request.log.warn({ family: row.family }, "réutilisation d'un jeton de rafraîchissement : famille révoquée");
        return null;
      }
      const subject = { kind: row.subject_kind, id: row.subject_id };
      if (!(await isActive(client, subject))) {
        await this.revokeFamily(client, row.family);
        return null;
      }
      const ttl = audience === "student" ? STUDENT_SESSION_MS : STAFF_REMEMBER_MS;
      const expiresAt = row.remember || audience === "student" ? now + ttl : row.expires_at;
      const token = await this.insert(client, row.family, subject, row.remember, expiresAt);
      await client.query("UPDATE sessions SET rotated_at = COALESCE(rotated_at, $2) WHERE id = $1", [row.id, now]);
      return { subject, family: row.family, token, maxAge: row.remember || audience === "student" ? expiresAt - now : null };
    });
    if (!outcome) {
      this.clearCookie(reply, audience);
      return null;
    }
    this.setCookie(reply, audience, outcome.token, outcome.maxAge);
    return { subject: outcome.subject, family: outcome.family };
  }

  /** Déconnexion : révoque la famille du cookie présenté. */
  async logout(request: FastifyRequest, reply: FastifyReply, audience: Audience): Promise<void> {
    const cookie = this.readCookie(request, audience);
    if (cookie) {
      const res = await this.pool.query<{ family: string }>("SELECT family FROM sessions WHERE id = $1", [cookie.id]);
      const family = res.rows[0]?.family;
      if (family) await this.revokeFamily(this.pool, family);
    }
    this.clearCookie(reply, audience);
  }

  async revokeFamily(db: Queryable, family: string): Promise<void> {
    await db.query("UPDATE sessions SET revoked_at = $2 WHERE family = $1 AND revoked_at IS NULL", [family, Date.now()]);
  }

  /** Révoque les sessions d'un compte, sauf éventuellement la session courante. */
  async revokeSubject(db: Queryable, subject: SessionSubject, exceptFamily?: string): Promise<void> {
    await db.query("UPDATE sessions SET revoked_at = $3 WHERE subject_kind = $1 AND subject_id = $2 AND revoked_at IS NULL AND family <> $4", [
      subject.kind,
      subject.id,
      Date.now(),
      exceptFamily ?? "",
    ]);
  }

  /** La session courante existe-t-elle encore (opérations sensibles) ? */
  async isFamilyActive(db: Queryable, family: string): Promise<boolean> {
    const res = await db.query("SELECT 1 FROM sessions WHERE family = $1 AND revoked_at IS NULL AND expires_at > $2 LIMIT 1", [family, Date.now()]);
    return (res.rowCount ?? 0) > 0;
  }
}
