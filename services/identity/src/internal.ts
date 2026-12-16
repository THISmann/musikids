import { randomInt } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { StaffQuerySchema, StudentQuerySchema, type StaffInfo, type StudentInfo } from "@musikids/contracts/internal";
import { SECRET_IMAGES } from "@musikids/contracts/student/contracts";
import { guardInternal } from "@musikids/service-kit/auth";
import { tx } from "@musikids/service-kit/db";
import { notFound } from "@musikids/service-kit/errors";
import { hashSecret } from "@musikids/service-kit/password";
import { z } from "zod";
import type { IdentityDeps } from "./context";
import { studentSecretMaterial } from "./crypto";
import { findStaffByEmail, findStudent, findStudentByCode, listStaff, listStudents, saveStudent, type StaffRow, type StudentRow } from "./repo";

function studentInfo(row: StudentRow): StudentInfo {
  const p = row.profile;
  return {
    id: row.id,
    code: row.code,
    firstName: p.firstName,
    age: p.age,
    tone: p.tone,
    instrument: p.instrument,
    level: p.level,
    registeredAt: p.registeredAt,
    parentValidated: p.parentValidated,
    device: p.device,
  };
}

function staffInfo(row: StaffRow): StaffInfo {
  return {
    id: row.id,
    role: row.role,
    status: row.status,
    email: row.email,
    firstName: row.profile.firstName,
    lastName: row.profile.lastName,
    displayName: row.profile.displayName,
    name: row.profile.name,
    tone: row.profile.tone,
  };
}

/** Tirage cryptographique de trois images distinctes (le secret de connexion de l'élève). */
function pickSecretImages(): (typeof SECRET_IMAGES)[number][] {
  const pool = [...SECRET_IMAGES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [pool[i], pool[j]] = [pool[j] as (typeof SECRET_IMAGES)[number], pool[i] as (typeof SECRET_IMAGES)[number]];
  }
  return pool.slice(0, 3);
}

const Params = z.object({ id: z.string().regex(/^[a-z0-9-]{1,60}$/) });

/** Routes internes : profils pour les autres services, actions de l'enseignant sur un compte élève. */
export function registerInternal(app: FastifyInstance, deps: IdentityDeps): void {
  void app.register(
    async (internal) => {
      guardInternal(internal, deps.config.INTERNAL_TOKEN);

      internal.post("/students/query", async (request) => {
        const query = StudentQuerySchema.parse(request.body);
        const rows = query.code ? [await findStudentByCode(deps.pool, query.code)].filter((r) => r !== undefined) : await listStudents(deps.pool, query.ids ?? []);
        return { students: rows.map(studentInfo) };
      });

      /** Nouvelles images secrètes (jeu de la PWA) ; les appareils connectés sont déconnectés. */
      internal.post("/students/:id/secret", async (request) => {
        const { id } = Params.parse(request.params);
        const images = pickSecretImages();
        await tx(deps.pool, async (client) => {
          const row = (await findStudent(client, id, true)) ?? notFound("Élève");
          await saveStudent(client, { ...row, secretHash: await hashSecret(studentSecretMaterial(row.code, images)), profile: { ...row.profile, device: null } });
          await deps.sessions.revokeSubject(client, { kind: "student", id });
        });
        return { images };
      });

      internal.post("/students/:id/logout", async (request) => {
        const { id } = Params.parse(request.params);
        await tx(deps.pool, async (client) => {
          const row = (await findStudent(client, id, true)) ?? notFound("Élève");
          await saveStudent(client, { ...row, profile: { ...row.profile, device: null } });
          await deps.sessions.revokeSubject(client, { kind: "student", id });
        });
        return { ok: true };
      });

      internal.post("/staff/query", async (request) => {
        const query = StaffQuerySchema.parse(request.body);
        const rows = query.email ? [await findStaffByEmail(deps.pool, query.email.toLowerCase())].filter((r) => r !== undefined) : await listStaff(deps.pool, query.ids ?? []);
        return { staff: rows.map(staffInfo) };
      });
    },
    { prefix: "/internal" },
  );
}
