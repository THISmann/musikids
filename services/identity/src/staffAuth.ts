import type { FastifyInstance, FastifyReply } from "fastify";
import { LoginRequestSchema, SessionSchema, TwoFactorRequestSchema, type LoginResult, type Session } from "@musikids/contracts/staff/auth";
import { verifyTotp } from "@musikids/security/totp";
import { tx, type Queryable } from "@musikids/service-kit/db";
import { checkOutput } from "@musikids/service-kit/endpoints";
import { HttpError } from "@musikids/service-kit/errors";
import { randomToken } from "@musikids/service-kit/ids";
import { burnVerify, verifySecret } from "@musikids/service-kit/password";
import { z } from "zod";
import { staffSubject, type IdentityDeps } from "./context";
import { sha256 } from "./crypto";
import { findStaff, findStaffByEmail, saveStaff, toStaffUser, type StaffRow } from "./repo";

const CHALLENGE_TTL_MS = 5 * 60_000;
const CHALLENGE_TRIES = 5;

export function assertActive(row: StaffRow): void {
  if (row.status === "suspended" || row.status === "deleted") {
    throw new HttpError("forbidden", "Ce compte est suspendu. Contactez l'administrateur de votre établissement.");
  }
}

/** Ouvre la session : cookie de rafraîchissement + jeton d'accès, et note la dernière connexion. */
export async function openStaffSession(deps: IdentityDeps, db: Queryable, reply: FastifyReply, row: StaffRow, remember: boolean): Promise<Session> {
  const family = await deps.sessions.open(db, reply, { kind: "staff", id: row.id }, remember);
  const updated = { ...row, profile: { ...row.profile, lastLogin: Date.now() } };
  await saveStaff(db, updated);
  return { ...deps.sessions.accessToken(staffSubject(updated, family)), user: toStaffUser(updated) };
}

/**
 * Connexion des adultes (écran 7.1) :
 *
 * - message générique et même durée de calcul que le compte existe ou non ;
 * - 5 échecs par adresse, puis 15 min de blocage ;
 * - 20 échecs par adresse IP, toutes adresses confondues, puis 15 min
 *   (pulvérisation d'un mot de passe courant sur beaucoup de comptes) ;
 * - double authentification TOTP (obligatoire pour les administrateurs) :
 *   défi aléatoire de 5 min et 5 essais, code non rejouable, et 10 codes
 *   faux par compte tous défis confondus (sinon, avec le mot de passe, on
 *   ouvrirait un défi neuf toutes les 5 tentatives).
 */
export function registerStaffAuth(app: FastifyInstance, deps: IdentityDeps): void {
  app.post("/v1/auth/staff", async (request, reply): Promise<LoginResult> => {
    const ipKey = `staff-ip:${request.ip}`;
    const ipCheck = await deps.limiters.staffIp.check(ipKey);
    if (!ipCheck.allowed) throw new HttpError("rate_limited", "Trop de tentatives depuis ce réseau", { retryAfterMs: ipCheck.retryAfterMs });
    const parsed = LoginRequestSchema.safeParse(request.body);
    if (!parsed.success) throw new HttpError("invalid_credentials", "E-mail ou mot de passe incorrect");
    const email = parsed.data.email.trim().toLowerCase();
    const key = `login:${email}`;
    const check = await deps.limiters.staffLogin.check(key);
    if (!check.allowed) throw new HttpError("locked", "Trop d'essais", { retryAfterMs: check.retryAfterMs });

    const row = await findStaffByEmail(deps.pool, email);
    const ok = row?.passwordHash ? await verifySecret(parsed.data.password, row.passwordHash) : await burnVerify(parsed.data.password);
    if (!row || !ok) {
      const ipAfter = await deps.limiters.staffIp.fail(ipKey);
      const after = await deps.limiters.staffLogin.fail(key);
      if (!ipAfter.allowed) request.log.warn({ event: "auth.staff.ip_locked" }, "connexions adultes bloquées pour cette adresse IP");
      if (!after.allowed) {
        request.log.warn({ event: "auth.staff.locked", account: row?.id ?? null }, "compte adulte bloqué après échecs");
        throw new HttpError("locked", "Trop d'essais", { retryAfterMs: after.retryAfterMs });
      }
      throw new HttpError("invalid_credentials", "E-mail ou mot de passe incorrect", { remainingAttempts: after.remaining });
    }
    await deps.limiters.staffLogin.succeed(key);
    assertActive(row);

    if (row.totpSecret || row.profile.twoFactorRequired) {
      if (!row.totpSecret) throw new HttpError("server", "Double authentification à configurer : contactez le support");
      const tfa = await deps.limiters.twoFactor.check(`2fa:${row.id}`);
      if (!tfa.allowed) throw new HttpError("locked", "Trop de codes faux : réessayez plus tard", { retryAfterMs: tfa.retryAfterMs });
      const challengeId = randomToken(32);
      const expiresAt = Date.now() + CHALLENGE_TTL_MS;
      await deps.pool.query("INSERT INTO challenges (id_hash, account_id, remember, expires_at) VALUES ($1, $2, $3, $4)", [
        sha256(challengeId),
        row.id,
        parsed.data.remember,
        expiresAt,
      ]);
      return { status: "2fa", challengeId, expiresAt };
    }
    const session = await openStaffSession(deps, deps.pool, reply, row, parsed.data.remember);
    return { status: "ok", session: checkOutput(SessionSchema, session, request, "auth.staff") };
  });

  app.post("/v1/auth/staff/2fa", async (request, reply): Promise<Session> => {
    const parsed = TwoFactorRequestSchema.safeParse(request.body);
    if (!parsed.success) throw new HttpError("invalid_code", "Code à 6 chiffres attendu");
    const session = await tx(deps.pool, async (client) => {
      const res = await client.query<{ account_id: string; remember: boolean; expires_at: number; tries: number }>(
        "SELECT account_id, remember, expires_at, tries FROM challenges WHERE id_hash = $1 FOR UPDATE",
        [sha256(parsed.data.challengeId)],
      );
      const challenge = res.rows[0];
      const expired = new HttpError("unauthorized", "Code expiré : reconnectez-vous");
      if (!challenge || challenge.expires_at < Date.now()) {
        if (challenge) await client.query("DELETE FROM challenges WHERE id_hash = $1", [sha256(parsed.data.challengeId)]);
        return expired;
      }
      const row = await findStaff(client, challenge.account_id, true);
      if (!row?.totpSecret) return expired;
      assertActive(row);
      const tfaKey = `2fa:${row.id}`;
      const tfa = await deps.limiters.twoFactor.check(tfaKey);
      if (!tfa.allowed) {
        await client.query("DELETE FROM challenges WHERE id_hash = $1", [sha256(parsed.data.challengeId)]);
        return new HttpError("locked", "Trop de codes faux : réessayez plus tard", { retryAfterMs: tfa.retryAfterMs });
      }
      const counter = await verifyTotp(deps.box.open(row.totpSecret), parsed.data.code, { lastCounter: row.totpLastCounter ?? -1 });
      if (counter === null) {
        const accountAfter = await deps.limiters.twoFactor.fail(tfaKey);
        if (!accountAfter.allowed) {
          request.log.warn({ event: "auth.2fa.locked", account: row.id }, "double authentification bloquée après codes faux");
          await client.query("DELETE FROM challenges WHERE id_hash = $1", [sha256(parsed.data.challengeId)]);
          return new HttpError("locked", "Trop de codes faux : réessayez plus tard", { retryAfterMs: accountAfter.retryAfterMs });
        }
        const tries = challenge.tries + 1;
        if (tries >= CHALLENGE_TRIES) {
          await client.query("DELETE FROM challenges WHERE id_hash = $1", [sha256(parsed.data.challengeId)]);
          return new HttpError("locked", "Trop d'essais : reconnectez-vous");
        }
        await client.query("UPDATE challenges SET tries = $2 WHERE id_hash = $1", [sha256(parsed.data.challengeId), tries]);
        return new HttpError("invalid_code", "Code incorrect", { remainingAttempts: CHALLENGE_TRIES - tries });
      }
      await client.query("DELETE FROM challenges WHERE id_hash = $1", [sha256(parsed.data.challengeId)]);
      await deps.limiters.twoFactor.succeed(tfaKey);
      return openStaffSession(deps, client, reply, { ...row, totpLastCounter: counter }, challenge.remember);
    });
    // Les échecs sont renvoyés après validation de la transaction : le compteur d'essais est bien enregistré.
    if (session instanceof HttpError) throw session;
    return checkOutput(SessionSchema, session, request, "auth.staff.2fa");
  });

  app.post("/v1/auth/password-reset", async (request, reply) => {
    const parsed = z.object({ email: z.email().max(254) }).safeParse(request.body);
    if (!parsed.success) throw new HttpError("validation", "Adresse e-mail invalide");
    const key = `reset:${parsed.data.email.trim().toLowerCase()}`;
    const check = await deps.limiters.reset.check(key);
    if (!check.allowed) throw new HttpError("rate_limited", "Trop de demandes", { retryAfterMs: check.retryAfterMs });
    await deps.limiters.reset.fail(key);
    // Réponse identique que l'adresse existe ou non. L'envoi du lien passe par le service de messagerie (hors périmètre).
    return reply.status(204).send();
  });
}
