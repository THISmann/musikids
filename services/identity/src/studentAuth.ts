import { randomInt } from "node:crypto";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Tone } from "@musikids/contracts/staff/common";
import {
  LoginRequestSchema,
  SessionSchema,
  SignupRequestSchema,
  StudentCodeSchema,
  type Avatar,
  type Session,
} from "@musikids/contracts/student/contracts";
import type { Queryable } from "@musikids/service-kit/db";
import { checkOutput } from "@musikids/service-kit/endpoints";
import { HttpError } from "@musikids/service-kit/errors";
import { burnVerify, hashSecret, verifySecret } from "@musikids/service-kit/password";
import { z } from "zod";
import { studentSubject, type IdentityDeps } from "./context";
import { studentSecretMaterial } from "./crypto";
import { findStudentByCode, saveStudent, toProfile, type StudentRow } from "./repo";

const AVATAR_TONE: Record<Avatar, Tone> = { leaf: "mint", fish: "lilac", heart: "pink", sun: "sand", moon: "lilac", music: "peach", star: "sand", cloud: "mint" };

/** Démo : le parent « valide » après un délai configurable (0 en production). */
export async function withParentCheck(deps: IdentityDeps, db: Queryable, row: StudentRow): Promise<StudentRow> {
  const delay = deps.config.PARENT_AUTO_VALIDATE_MS;
  if (row.profile.parentValidated || delay === 0 || Date.now() - row.createdAt < delay) return row;
  const updated = { ...row, profile: { ...row.profile, parentValidated: true } };
  await saveStudent(db, updated);
  return updated;
}

export async function openStudentSession(deps: IdentityDeps, db: Queryable, reply: FastifyReply, row: StudentRow): Promise<Session> {
  const fresh = await withParentCheck(deps, db, row);
  const family = await deps.sessions.open(db, reply, { kind: "student", id: row.id }, true);
  return { ...deps.sessions.accessToken(studentSubject(fresh, family)), profile: toProfile(fresh) };
}

function codeLetters(firstName: string): string {
  return firstName.normalize("NFD").replace(/[^A-Za-z]/g, "").toUpperCase().padEnd(3, "X").slice(0, 3);
}

/**
 * Comptes élèves (PWA) : code public + trois images secrètes.
 *
 * - le secret haché lie le code et les images (Argon2id) ;
 * - 5 essais faux par code, puis 5 min de blocage ;
 * - 40 essais faux par adresse IP, tous codes confondus, puis 10 min ;
 * - même calcul que le code existe ou non ; recherche de code limitée par
 *   client pour freiner l'énumération ; aucune donnée au-delà du prénom.
 */
export function registerStudentAuth(app: FastifyInstance, deps: IdentityDeps): void {
  app.get("/v1/students/lookup", async (request) => {
    const parsed = z.object({ code: StudentCodeSchema }).safeParse(request.query);
    if (!parsed.success) throw new HttpError("validation", "Code élève invalide");
    const key = `lookup:${request.ip}`;
    const check = await deps.limiters.lookup.check(key);
    if (!check.allowed) throw new HttpError("rate_limited", "Trop de recherches", { retryAfterMs: check.retryAfterMs });
    const row = await findStudentByCode(deps.pool, parsed.data.code);
    if (!row) {
      await deps.limiters.lookup.fail(key);
      throw new HttpError("not_found", "Aucun compte avec ce code");
    }
    return { firstName: row.profile.firstName };
  });

  app.post("/v1/auth/student", async (request, reply) => {
    // Le secret n'a que 729 combinaisons : sans plafond par IP, on essaierait une combinaison sur chaque code.
    const ipKey = `student-ip:${request.ip}`;
    const ipCheck = await deps.limiters.studentIp.check(ipKey);
    if (!ipCheck.allowed) throw new HttpError("rate_limited", "Trop d'essais depuis ce réseau", { retryAfterMs: ipCheck.retryAfterMs });
    const parsed = LoginRequestSchema.safeParse(request.body);
    if (!parsed.success) throw new HttpError("invalid_credentials", "Images incorrectes");
    const { code, images } = parsed.data;
    const key = `login:${code}`;
    const check = await deps.limiters.studentLogin.check(key);
    if (!check.allowed) throw new HttpError("locked", "Compte bloqué", { retryAfterMs: check.retryAfterMs });
    const row = await findStudentByCode(deps.pool, code);
    const material = studentSecretMaterial(code, images);
    const ok = row ? await verifySecret(material, row.secretHash) : await burnVerify(material);
    if (!row || !ok) {
      const ipAfter = await deps.limiters.studentIp.fail(ipKey);
      const after = await deps.limiters.studentLogin.fail(key);
      if (!ipAfter.allowed) request.log.warn({ event: "auth.student.ip_locked" }, "connexions élèves bloquées pour cette adresse IP");
      if (!after.allowed) throw new HttpError("locked", "Compte bloqué", { retryAfterMs: after.retryAfterMs });
      throw new HttpError("invalid_credentials", "Images incorrectes", { remainingAttempts: after.remaining });
    }
    await deps.limiters.studentLogin.succeed(key);
    return checkOutput(SessionSchema, await openStudentSession(deps, deps.pool, reply, row), request, "auth.student");
  });

  app.post("/v1/students", async (request, reply) => {
    const key = `signup:${request.ip}`;
    const check = await deps.limiters.parentHelp.check(key);
    if (!check.allowed) throw new HttpError("rate_limited", "Trop d'inscriptions", { retryAfterMs: check.retryAfterMs });
    const parsed = SignupRequestSchema.safeParse(request.body);
    if (!parsed.success) throw new HttpError("validation", parsed.error.issues[0]?.message ?? "Inscription invalide");
    const data = parsed.data;
    await deps.limiters.parentHelp.fail(key);

    let code = "";
    for (let i = 0; i < 50 && !code; i++) {
      const candidate = `${codeLetters(data.firstName)}-${String(randomInt(1000, 10_000))}`;
      if (!(await findStudentByCode(deps.pool, candidate))) code = candidate;
    }
    if (!code) throw new HttpError("conflict", "Réessayez dans un instant");
    const now = Date.now();
    const row: StudentRow = {
      id: `s-${code.toLowerCase()}`,
      code,
      secretHash: await hashSecret(studentSecretMaterial(code, data.images)),
      parentEmail: data.parentEmail.toLowerCase(),
      profile: {
        firstName: data.firstName,
        age: data.age,
        tone: AVATAR_TONE[data.avatar],
        avatar: data.avatar,
        instrument: data.instrument,
        level: data.level === "unknown" ? (data.age <= 7 ? "eveil" : "initiation") : data.level,
        interests: data.interests,
        naming: data.naming,
        parentValidated: false,
        registeredAt: now,
        device: null,
      },
      createdAt: now,
    };
    await saveStudent(deps.pool, row);
    // L'e-mail de validation au parent part du service de messagerie (hors périmètre).
    return checkOutput(SessionSchema, await openStudentSession(deps, deps.pool, reply, row), request, "students.create");
  });

  app.post("/v1/auth/parent-help", async (request, reply) => {
    const parsed = z.object({ code: StudentCodeSchema }).safeParse(request.body);
    if (!parsed.success) throw new HttpError("validation", "Code élève invalide");
    const key = `parent:${parsed.data.code}`;
    const check = await deps.limiters.parentHelp.check(key);
    if (!check.allowed) throw new HttpError("rate_limited", "Trop de demandes", { retryAfterMs: check.retryAfterMs });
    await deps.limiters.parentHelp.fail(key);
    // Réponse identique que le code existe ou non (pas d'énumération).
    return reply.status(204).send();
  });
}
