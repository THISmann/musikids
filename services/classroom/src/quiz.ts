import { SourcesCheckResultSchema } from "@musikids/contracts/internal";
import type { endpoints } from "@musikids/contracts/staff/endpoints";
import type { Quiz } from "@musikids/contracts/staff/quiz";
import { DEFAULT_QUIZ_SETTINGS } from "@musikids/demo-data/staff/teaching";
import type { QuizRow } from "@musikids/demo-data/staff/state";
import type { HandlerMap } from "@musikids/service-kit/endpoints";
import { HttpError, notFound } from "@musikids/service-kit/errors";
import { newId } from "@musikids/service-kit/ids";
import { ownClass, type Ctx } from "./context";

export function toQuiz(row: QuizRow): Quiz {
  const { teacherId: _t, ...quiz } = row;
  return quiz;
}

async function ownQuiz(ctx: Ctx, id: string): Promise<QuizRow> {
  return (await ctx.s.quizzesOf(ctx.principal.id)).find((q) => q.id === id) ?? notFound("Quiz");
}

type QuizEndpoints = "teacher.quizzes" | "teacher.quiz" | "teacher.quiz.create" | "teacher.quiz.update" | "teacher.quiz.open";

export const quizHandlers: HandlerMap<typeof endpoints, QuizEndpoints, Ctx> = {
  async "teacher.quizzes"(_input, ctx) {
    return [...(await ctx.s.quizzesOf(ctx.principal.id))].sort((a, b) => (b.scheduledAt ?? Infinity) - (a.scheduledAt ?? Infinity)).map(toQuiz);
  },

  async "teacher.quiz"({ quizId }, ctx) {
    return toQuiz(await ownQuiz(ctx, quizId));
  },

  async "teacher.quiz.create"({ classId, title }, ctx) {
    const cls = await ownClass(ctx, classId);
    const quiz: QuizRow = {
      id: newId("qz"),
      teacherId: ctx.principal.id,
      classId: cls.id,
      className: cls.name,
      title,
      status: "draft",
      scheduledAt: null,
      settings: { ...DEFAULT_QUIZ_SETTINGS, mode: cls.teams.length >= 2 ? "team" : "individual" },
      blocks: [],
    };
    (await ctx.s.quizzesOf(ctx.principal.id)).push(quiz);
    return toQuiz(quiz);
  },

  async "teacher.quiz.update"(input, ctx) {
    const quiz = await ownQuiz(ctx, input.quizId);
    if (quiz.status === "live" || quiz.status === "done") throw new HttpError("conflict", "Ce quiz ne peut plus être modifié");
    if (input.title !== undefined) quiz.title = input.title;
    if (input.settings !== undefined) {
      const cls = await ownClass(ctx, quiz.classId);
      if (input.settings.mode === "team" && input.settings.teams === "permanent" && cls.teams.length < 2) {
        throw new HttpError("validation", "Créez au moins deux équipes permanentes dans la classe");
      }
      quiz.settings = input.settings;
    }
    if (input.blocks !== undefined) {
      const ids = [...new Set(input.blocks.map((b) => b.sourceId))];
      const { unknown } = await ctx.deps.content.post("/internal/sources/check", SourcesCheckResultSchema, { ids }, ctx.requestId);
      if (unknown.length) throw new HttpError("validation", "Source de question inconnue");
      quiz.blocks = input.blocks;
    }
    if (input.scheduledAt !== undefined) {
      quiz.scheduledAt = input.scheduledAt;
      if (quiz.status === "draft" && input.scheduledAt !== null) quiz.status = "scheduled";
    }
    return toQuiz(quiz);
  },

  async "teacher.quiz.open"({ quizId }, ctx) {
    const quiz = await ownQuiz(ctx, quizId);
    if (!quiz.blocks.length) throw new HttpError("validation", "Ajoutez au moins une question");
    if (quiz.status === "done") throw new HttpError("conflict", "Ce quiz est terminé");
    if (quiz.status !== "live") quiz.status = "open";
    return toQuiz(quiz);
  },
};
