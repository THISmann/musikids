import type { FastifyInstance } from "fastify";
import { ChatModeChangeSchema, LiveStatusSchema, TransferSchema, type LiveSetup } from "@musikids/contracts/internal";
import { IdSchema } from "@musikids/contracts/staff/common";
import type { Team } from "@musikids/contracts/staff/classes";
import { createRng, shuffle } from "@musikids/music-core/music/random";
import { hashSeed } from "@musikids/demo-data/staff/teaching";
import { guardInternal } from "@musikids/service-kit/auth";
import { HttpError, notFound } from "@musikids/service-kit/errors";
import { readWork, writeWork } from "@musikids/service-kit/uow";
import { z } from "zod";
import { toQuiz } from "./quiz";
import { People, teacherDisplayName, type ClassroomDeps } from "./context";
import { CLASSROOM_LOCK, ClassroomState, tables } from "./state";

function parse<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) throw new HttpError("validation", result.error.issues[0]?.message ?? "Requête invalide");
  return result.data;
}

const TEAM_COLORS = ["teal", "peach", "lilac", "sand", "pink"] as const;

/** Routes réservées aux autres services (secret partagé), jamais exposées par la passerelle. */
export function registerInternal(app: FastifyInstance, deps: ClassroomDeps): void {
  void app.register(
    async (scope) => {
      guardInternal(scope, deps.config.INTERNAL_TOKEN);

      /** Nombre de classes et d'élèves par enseignant (écran 12.1). */
      scope.post("/teachers/stats", async (request) => {
        const { ids } = parse(z.object({ ids: z.array(IdSchema).max(500) }), request.body);
        const rows = await tables.classes.listIn(deps.pool, "teacher_id", ids);
        const stats: Record<string, { classes: number; students: number }> = {};
        for (const id of ids) {
          const mine = rows.filter((c) => c.teacherId === id);
          stats[id] = { classes: mine.length, students: new Set(mine.flatMap((c) => c.studentIds)).size };
        }
        return { stats };
      });

      /** Suppression d'un enseignant : ses classes passent à un collègue, ou sont archivées. */
      scope.post("/teachers/:teacherId/transfer", async (request) => {
        const { teacherId } = parse(z.object({ teacherId: IdSchema }), request.params);
        const { to } = parse(TransferSchema, request.body);
        const owner = to ?? "archived";
        return writeWork(deps.pool, CLASSROOM_LOCK, async (uow) => {
          const s = new ClassroomState(uow);
          const [classes, homework, corrections, quizzes] = await Promise.all([s.classesOf(teacherId), s.homeworkOf(teacherId), s.correctionsOf(teacherId), s.quizzesOf(teacherId)]);
          for (const row of [...classes, ...homework, ...corrections, ...quizzes]) row.teacherId = owner;
          return { classes: classes.length };
        });
      });

      /** Modération (12.3) : le salon d'une classe est limité aux réactions. */
      scope.post("/classes/:classId/chat-mode", async (request) => {
        const { classId } = parse(z.object({ classId: IdSchema }), request.params);
        const { mode } = parse(ChatModeChangeSchema, request.body);
        return writeWork(deps.pool, CLASSROOM_LOCK, async (uow) => {
          const [cls] = await new ClassroomState(uow).classById(classId);
          if (!cls) notFound("Classe");
          cls.chatMode = mode;
          return { ok: true as const };
        });
      });

      /** Composition d'un quiz en direct pour le service `live` : quiz, joueurs, équipes. */
      scope.get("/live/:quizId/setup", async (request): Promise<LiveSetup> => {
        const { quizId } = parse(z.object({ quizId: IdSchema }), request.params);
        return readWork(deps.pool, async (uow) => {
          const s = new ClassroomState(uow);
          const [quiz] = await s.quiz(quizId);
          if (!quiz) notFound("Quiz");
          const [cls] = await s.classById(quiz.classId);
          if (!cls) notFound("Classe");
          const people = new People(deps, s, request.id);
          const students = await people.ofClass(cls);
          let teams: Team[] = [];
          if (quiz.settings.mode === "team") {
            if (cls.teams.length >= 2) teams = cls.teams.filter((t) => t.memberIds.length > 0);
            else {
              const rng = createRng(hashSeed(quiz.id));
              const order = shuffle(rng, students.map((st) => st.id));
              teams = Array.from({ length: 4 }, (_, i) => ({ id: `t-auto-${String(i + 1)}`, name: `Équipe ${String(i + 1)}`, color: TEAM_COLORS[i] ?? "teal", memberIds: order.filter((_, k) => k % 4 === i), captainId: order[i] ?? null }));
            }
          }
          const teamOf = (id: string) => teams.find((t) => t.memberIds.includes(id))?.id ?? null;
          return {
            teacherId: quiz.teacherId,
            teacherName: await teacherDisplayName({ people }, quiz.teacherId),
            quiz: toQuiz(quiz),
            players: students
              .filter((st) => quiz.settings.mode !== "team" || teamOf(st.id) !== null)
              .map((st) => ({
                id: st.id,
                firstName: st.firstName,
                tone: st.tone,
                teamId: teamOf(st.id),
                skill: Math.max(0, Math.min(1, st.skills.reduce((a, b) => a + b, 0) / (st.skills.length * 100))),
              })),
            teams: teams.map((t) => ({ id: t.id, name: t.name, color: t.color, captainId: t.captainId })),
            presetsOnly: cls.chatMode === "reactions",
          };
        });
      });

      scope.post("/live/:quizId/status", async (request) => {
        const { quizId } = parse(z.object({ quizId: IdSchema }), request.params);
        const { status } = parse(LiveStatusSchema, request.body);
        return writeWork(deps.pool, CLASSROOM_LOCK, async (uow) => {
          const [quiz] = await new ClassroomState(uow).quiz(quizId);
          if (!quiz) notFound("Quiz");
          quiz.status = status;
          return { ok: true as const };
        });
      });

      /** Compteurs globaux pour les statistiques de l'administration (12.5). */
      scope.get("/counts", async () => {
        const res = await deps.pool.query<{ classes: number; students: number; live: number }>(
          `SELECT (SELECT count(*)::int FROM classes WHERE teacher_id <> 'archived') AS classes,
                  (SELECT count(DISTINCT s)::int FROM classes, jsonb_array_elements_text(data->'studentIds') AS s) AS students,
                  (SELECT count(*)::int FROM quizzes WHERE data->>'status' = 'live') AS live`,
        );
        const row = res.rows[0];
        return { classes: row?.classes ?? 0, students: row?.students ?? 0, liveQuizzes: row?.live ?? 0 };
      });
    },
    { prefix: "/internal" },
  );
}
