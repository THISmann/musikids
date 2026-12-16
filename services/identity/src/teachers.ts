import type { FastifyInstance } from "fastify";
import type { TeacherAccount } from "@musikids/contracts/staff/admin";
import { endpoints } from "@musikids/contracts/staff/endpoints";
import type { Principal } from "@musikids/service-kit/auth";
import { tx, type Queryable } from "@musikids/service-kit/db";
import { registerEndpoints, type HandlerMap } from "@musikids/service-kit/endpoints";
import { HttpError, notFound } from "@musikids/service-kit/errors";
import { newId } from "@musikids/service-kit/ids";
import { journal } from "@musikids/service-kit/outbox";
import { TeacherStatsResultSchema as StatsSchema } from "@musikids/contracts/internal";
import { z } from "zod";
import type { IdentityDeps } from "./context";
import { findStaff, findStaffByEmail, listTeachers, saveStaff, type StaffRow } from "./repo";

interface Ctx {
  principal: Principal;
  deps: IdentityDeps;
  requestId: string;
}

/** Comptes réels : compteurs tirés du service des classes ; comptes de démonstration : valeurs enregistrées. */
async function toAccounts(ctx: Ctx, rows: StaffRow[]): Promise<TeacherAccount[]> {
  const real = rows.filter((r) => r.passwordHash !== null).map((r) => r.id);
  const { stats } = real.length ? await ctx.deps.classroom.post("/internal/teachers/stats", StatsSchema, { ids: real }, ctx.requestId) : { stats: {} };
  return rows.map((r) => {
    const s = stats[r.id];
    return {
      id: r.id,
      name: r.profile.name,
      email: r.email,
      school: r.profile.school,
      tone: r.profile.tone,
      classes: s?.classes ?? r.profile.seedClasses,
      students: s?.students ?? r.profile.seedStudents,
      twoFactor: r.totpSecret !== null,
      lastLogin: r.profile.lastLogin,
      status: r.status,
    };
  });
}

async function teacher(db: Queryable, id: string, lock = false): Promise<StaffRow> {
  const row = await findStaff(db, id, lock);
  if (!row || row.role !== "teacher" || row.status === "deleted") notFound("Enseignant");
  return row;
}

type TeacherEndpoints = "admin.teachers" | "admin.teacher.invite" | "admin.teacher.update";

const handlers: HandlerMap<typeof endpoints, TeacherEndpoints, Ctx> = {
  async "admin.teachers"(_input, ctx) {
    return toAccounts(ctx, await listTeachers(ctx.deps.pool));
  },

  async "admin.teacher.invite"(input, ctx) {
    const email = input.email.toLowerCase();
    const row = await tx(ctx.deps.pool, async (client) => {
      const existing = await findStaffByEmail(client, email);
      if (existing && existing.status !== "deleted") throw new HttpError("conflict", "Un compte existe déjà avec cette adresse");
      const [firstName = input.name, ...rest] = input.name.split(" ");
      const created: StaffRow = {
        id: existing?.id ?? newId("u"),
        email,
        role: "teacher",
        status: "invited",
        passwordHash: null,
        totpSecret: null,
        totpPending: null,
        totpLastCounter: null,
        profile: {
          firstName,
          lastName: rest.join(" "),
          displayName: input.name,
          school: input.school,
          tone: "peach",
          notifications: { newSubmission: true, weeklyDigest: true, inactiveStudents: true },
          twoFactorRequired: false,
          name: input.name,
          lastLogin: null,
          seedClasses: 0,
          seedStudents: 0,
        },
        createdAt: Date.now(),
      };
      await saveStaff(client, created);
      // L'e-mail d'invitation (lien valable 72 h) part du service de messagerie (hors périmètre).
      await journal(client, ctx.principal, "Invitation envoyée", `${input.name} · lien valable 72 h`);
      return created;
    });
    const [account] = await toAccounts(ctx, [row]);
    return account as TeacherAccount;
  },

  async "admin.teacher.update"({ teacherId, action, transferTo }, ctx) {
    const current = await teacher(ctx.deps.pool, teacherId);
    let moved = 0;
    let targetName = "";
    if (action === "delete") {
      if (transferTo) {
        const target = await findStaff(ctx.deps.pool, transferTo);
        if (!target || target.role !== "teacher" || target.status !== "active" || target.id === teacherId) {
          throw new HttpError("validation", "Choisissez un enseignant actif pour reprendre les classes");
        }
        targetName = target.profile.name;
      }
      const result = await ctx.deps.classroom.post(`/internal/teachers/${encodeURIComponent(teacherId)}/transfer`, z.object({ classes: z.number().int() }), { to: transferTo ?? null }, ctx.requestId);
      moved = result.classes;
    }
    const row = await tx(ctx.deps.pool, async (client) => {
      const t = await teacher(client, current.id, true);
      const subject = { kind: "staff" as const, id: t.id };
      switch (action) {
        case "suspend":
          if (t.status === "suspended") throw new HttpError("conflict", "Déjà suspendu");
          t.status = "suspended";
          await ctx.deps.sessions.revokeSubject(client, subject);
          await journal(client, ctx.principal, "Enseignant suspendu", t.profile.name);
          break;
        case "reactivate":
          if (t.status !== "suspended") throw new HttpError("conflict", "Ce compte n'est pas suspendu");
          t.status = t.passwordHash ? "active" : "invited";
          await journal(client, ctx.principal, "Enseignant réactivé", t.profile.name);
          break;
        case "resend":
          if (t.status !== "invited") throw new HttpError("conflict", "Ce compte est déjà activé");
          await journal(client, ctx.principal, "Invitation renvoyée", t.profile.name);
          break;
        case "reset2fa":
          t.totpSecret = null;
          t.totpPending = null;
          await ctx.deps.sessions.revokeSubject(client, subject);
          await journal(client, ctx.principal, "Double authentification réinitialisée", t.profile.name);
          break;
        case "delete":
          t.status = "deleted";
          await ctx.deps.sessions.revokeSubject(client, subject);
          await journal(client, ctx.principal, "Enseignant supprimé", `${t.profile.name} · ${String(moved)} classe(s) ${targetName ? `transférée(s) à ${targetName}` : "archivée(s)"}`);
          break;
      }
      await saveStaff(client, t);
      return t;
    });
    const [account] = await toAccounts(ctx, [row]);
    return account as TeacherAccount;
  },
};

export function registerTeacherEndpoints(app: FastifyInstance, deps: IdentityDeps): void {
  registerEndpoints(app, deps.verifier, endpoints, handlers, (principal, request) => ({ principal, deps, requestId: request.id }));
}
