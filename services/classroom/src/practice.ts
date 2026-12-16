import type { FastifyInstance } from "fastify";
import { DaySchema, PracticeResultSchema, TeacherPracticeSchema } from "@musikids/contracts/practice";
import { authenticate } from "@musikids/service-kit/auth";
import { HttpError } from "@musikids/service-kit/errors";
import type { JwtVerifier } from "@musikids/service-kit/jwt";
import { readWork } from "@musikids/service-kit/uow";
import { z } from "zod";
import { People, type ClassroomDeps } from "./context";
import { teacherStudents } from "./orchestra";
import { ClassroomState } from "./state";

/** Suivi de la pratique quotidienne : les élèves des classes de l'enseignant, et leurs statistiques (service `progress`). */
export function registerPracticeRoutes(app: FastifyInstance, deps: ClassroomDeps, verifier: JwtVerifier): void {
  app.get("/v1/teacher/practice", async (request) => {
    const principal = authenticate(verifier, request, ["teacher"]);
    const parsed = z.object({ day: DaySchema }).safeParse(request.query);
    if (!parsed.success) throw new HttpError("validation", "Date invalide");
    const today = parsed.data.day;
    const students = await readWork(deps.pool, (uow) => {
      const s = new ClassroomState(uow);
      return teacherStudents(s, new People(deps, s, request.id), principal.id);
    });
    const { students: stats } = await deps.progress.post("/internal/practice/query", PracticeResultSchema, { ids: students.map((s) => s.id), today }, request.id);
    const empty = { points: 0, weekPoints: 0, streak: 0, days: [], byKind: {}, lastAt: null };
    return TeacherPracticeSchema.parse({ today, students: students.map((s) => ({ ...s, stats: stats[s.id] ?? empty })) });
  });
}
