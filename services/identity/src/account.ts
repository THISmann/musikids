import type { FastifyInstance } from "fastify";
import { ProfilePatchSchema, SessionSchema as StaffSessionSchema, StaffUserSchema } from "@musikids/contracts/staff/auth";
import { endpoints } from "@musikids/contracts/staff/endpoints";
import { ProfileSchema, SessionSchema as StudentSessionSchema, SettingsPatchSchema } from "@musikids/contracts/student/contracts";
import { generateTotpSecret, otpauthUri, totpCounter, verifyTotp } from "@musikids/security/totp";
import { authenticate, type Principal } from "@musikids/service-kit/auth";
import { tx } from "@musikids/service-kit/db";
import { checkOutput, parseInput, registerEndpoints, type HandlerMap } from "@musikids/service-kit/endpoints";
import { HttpError, notFound } from "@musikids/service-kit/errors";
import { hashSecret, verifySecret } from "@musikids/service-kit/password";
import { staffSubject, studentSubject, type IdentityDeps } from "./context";
import { findStaff, findStudent, saveStaff, saveStudent, toProfile, toStaffUser, type StaffRow } from "./repo";
import { withParentCheck } from "./studentAuth";

/** Rafraîchissement et déconnexion, communs aux deux applications. */
export function registerSessionRoutes(app: FastifyInstance, deps: IdentityDeps): void {
  app.post("/v1/auth/refresh", async (request, reply) => {
    const audience = deps.sessions.audienceOf(request);
    const rotated = await deps.sessions.rotate(request, reply, audience, async (client, subject) => {
      if (subject.kind === "student") return Boolean(await findStudent(client, subject.id));
      const row = await findStaff(client, subject.id);
      return row?.status === "active" && row.passwordHash !== null;
    });
    if (!rotated) throw new HttpError("unauthorized", "Session expirée");
    if (rotated.subject.kind === "staff") {
      const row = (await findStaff(deps.pool, rotated.subject.id)) ?? notFound("Compte");
      return checkOutput(StaffSessionSchema, { ...deps.sessions.accessToken(staffSubject(row, rotated.family)), user: toStaffUser(row) }, request, "auth.refresh");
    }
    const found = (await findStudent(deps.pool, rotated.subject.id)) ?? notFound("Compte");
    const row = await withParentCheck(deps, deps.pool, found);
    return checkOutput(StudentSessionSchema, { ...deps.sessions.accessToken(studentSubject(row, rotated.family)), profile: toProfile(row) }, request, "auth.refresh");
  });

  app.post("/v1/auth/logout", async (request, reply) => {
    await deps.sessions.logout(request, reply, deps.sessions.audienceOf(request));
    return reply.status(204).send();
  });

  /** Un seul chemin pour les deux publics : le rôle du jeton choisit le contrat. */
  app.patch("/v1/me", async (request) => {
    const principal = authenticate(deps.verifier, request, ["teacher", "admin", "student"]);
    if (principal.role === "student") {
      const patch = parseInput(SettingsPatchSchema, request, "PATCH");
      const row = (await findStudent(deps.pool, principal.id)) ?? notFound("Compte");
      const updated = {
        ...row,
        profile: {
          ...row.profile,
          ...(patch.avatar !== undefined ? { avatar: patch.avatar } : {}),
          ...(patch.naming !== undefined ? { naming: patch.naming } : {}),
          ...(patch.instrument !== undefined ? { instrument: patch.instrument } : {}),
        },
      };
      await saveStudent(deps.pool, updated);
      return checkOutput(ProfileSchema, toProfile(updated), request, "me.update.student");
    }
    const input = parseInput(ProfilePatchSchema, request, "PATCH");
    const row = (await findStaff(deps.pool, principal.id)) ?? notFound("Compte");
    const updated: StaffRow = {
      ...row,
      profile: {
        ...row.profile,
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.school !== undefined ? { school: input.school } : {}),
        notifications: { ...row.profile.notifications, ...input.notifications },
      },
    };
    await saveStaff(deps.pool, updated);
    return checkOutput(StaffUserSchema, toStaffUser(updated), request, "me.update");
  });
}

interface AccountCtx {
  principal: Principal;
  deps: IdentityDeps;
}

type AccountEndpoints = "me.password" | "me.twoFactor.setup" | "me.twoFactor.enable" | "me.twoFactor.disable";

/** Charge le compte de la session courante, verrouillé ; la session doit être encore active. */
async function withAccount<T>(ctx: AccountCtx, work: (row: StaffRow, client: Parameters<Parameters<typeof tx>[1]>[0]) => Promise<T>): Promise<T> {
  return tx(ctx.deps.pool, async (client) => {
    if (!(await ctx.deps.sessions.isFamilyActive(client, ctx.principal.sid))) throw new HttpError("unauthorized", "Session expirée");
    const row = (await findStaff(client, ctx.principal.id, true)) ?? notFound("Compte");
    return work(row, client);
  });
}

/**
 * Revérifie le mot de passe dans une session ouverte. Les échecs sont
 * comptés par compte : un jeton volé ne permet pas de deviner le mot de
 * passe (et donc de le changer) en essayant sans limite.
 */
async function confirmPassword(ctx: AccountCtx, row: StaffRow, password: string, message: string): Promise<void> {
  const key = `password:${row.id}`;
  const check = await ctx.deps.limiters.password.check(key);
  if (!check.allowed) throw new HttpError("locked", "Trop d'essais : réessayez plus tard", { retryAfterMs: check.retryAfterMs });
  if (row.passwordHash && (await verifySecret(password, row.passwordHash))) {
    await ctx.deps.limiters.password.succeed(key);
    return;
  }
  const after = await ctx.deps.limiters.password.fail(key);
  if (!after.allowed) throw new HttpError("locked", "Trop d'essais : réessayez plus tard", { retryAfterMs: after.retryAfterMs });
  throw new HttpError("invalid_credentials", message, { status: 400, remainingAttempts: after.remaining });
}

const accountHandlers: HandlerMap<typeof endpoints, AccountEndpoints, AccountCtx> = {
  async "me.password"(input, ctx) {
    await withAccount(ctx, async (row, client) => {
      await confirmPassword(ctx, row, input.current, "Mot de passe actuel incorrect");
      if (input.next === input.current) throw new HttpError("validation", "Choisissez un mot de passe différent de l'actuel");
      await saveStaff(client, { ...row, passwordHash: await hashSecret(input.next) });
      await ctx.deps.sessions.revokeSubject(client, { kind: "staff", id: row.id }, ctx.principal.sid);
    });
    return { ok: true };
  },

  async "me.twoFactor.setup"(_input, ctx) {
    return withAccount(ctx, async (row, client) => {
      if (row.totpSecret) throw new HttpError("conflict", "La double authentification est déjà active");
      const secret = generateTotpSecret();
      await saveStaff(client, { ...row, totpPending: ctx.deps.box.seal(secret) });
      return { secret, uri: otpauthUri(secret, row.email) };
    });
  },

  async "me.twoFactor.enable"(input, ctx) {
    return withAccount(ctx, async (row, client) => {
      if (!row.totpPending) throw new HttpError("conflict", "Recommencez l'activation");
      const key = `2fa:${row.id}`;
      const check = await ctx.deps.limiters.twoFactor.check(key);
      if (!check.allowed) throw new HttpError("locked", "Trop de codes faux : réessayez plus tard", { retryAfterMs: check.retryAfterMs });
      const counter = await verifyTotp(ctx.deps.box.open(row.totpPending), input.code);
      if (counter === null) {
        const after = await ctx.deps.limiters.twoFactor.fail(key);
        if (!after.allowed) throw new HttpError("locked", "Trop de codes faux : réessayez plus tard", { retryAfterMs: after.retryAfterMs });
        throw new HttpError("invalid_code", "Code incorrect", { remainingAttempts: after.remaining });
      }
      await ctx.deps.limiters.twoFactor.succeed(key);
      const updated = { ...row, totpSecret: row.totpPending, totpPending: null, totpLastCounter: counter };
      await saveStaff(client, updated);
      await ctx.deps.sessions.revokeSubject(client, { kind: "staff", id: row.id }, ctx.principal.sid);
      return toStaffUser(updated);
    });
  },

  async "me.twoFactor.disable"(input, ctx) {
    return withAccount(ctx, async (row, client) => {
      if (row.profile.twoFactorRequired) throw new HttpError("forbidden", "La double authentification est obligatoire pour les administrateurs");
      await confirmPassword(ctx, row, input.password, "Mot de passe incorrect");
      const updated = { ...row, totpSecret: null, totpPending: null, totpLastCounter: totpCounter(Date.now()) };
      await saveStaff(client, updated);
      // Changement de sécurité du compte : les autres appareils doivent se reconnecter.
      await ctx.deps.sessions.revokeSubject(client, { kind: "staff", id: row.id }, ctx.principal.sid);
      return toStaffUser(updated);
    });
  },
};

export function registerAccountEndpoints(app: FastifyInstance, deps: IdentityDeps): void {
  registerEndpoints(app, deps.verifier, endpoints, accountHandlers, (principal) => ({ principal, deps }));
}
