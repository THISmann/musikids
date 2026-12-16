import { ApiError } from "../../ApiClient";
import type { Quiz, QuizBlock, QuizSource } from "../../contracts/quiz";
import { DEFAULT_QUIZ_SETTINGS } from "../seed/teaching";
import type { QuizRow } from "../state";
import { newId, notFound, ownClass, type Ctx, type Handlers } from "./context";

export function toQuiz(row: QuizRow): Quiz {
  const { teacherId: _t, ...quiz } = row;
  return quiz;
}

export function ownQuiz(ctx: Ctx, id: string): QuizRow {
  return ctx.state.quizzes.find((q) => q.id === id && q.teacherId === ctx.user.id) ?? notFound("Quiz");
}

export function blockKind(type: string): QuizBlock["kind"] {
  if (type.includes("interval") || type.includes("chord") || type.includes("pitch") || type.includes("contour")) return "interval";
  if (type.startsWith("note_")) return "naming";
  if (type.includes("dictation") && !type.startsWith("rhythm")) return "dictation";
  if (type.includes("clap") || type === "pulse" || type.startsWith("rhythm") || type === "polyrhythm") return "clapback";
  if (type === "canon") return "canon";
  if (type.includes("duration")) return "duration";
  return "truefalse";
}

type QuizEndpoints = "teacher.quizzes" | "teacher.quiz" | "teacher.quiz.sources" | "teacher.quiz.create" | "teacher.quiz.update" | "teacher.quiz.open";

export const quizHandlers: Handlers<QuizEndpoints> = {
  "teacher.quizzes"(_input, ctx) {
    return ctx.state.quizzes
      .filter((q) => q.teacherId === ctx.user.id)
      .sort((a, b) => (b.scheduledAt ?? Infinity) - (a.scheduledAt ?? Infinity))
      .map(toQuiz);
  },

  "teacher.quiz"({ quizId }, ctx) {
    return toQuiz(ownQuiz(ctx, quizId));
  },

  "teacher.quiz.sources"({ query }, ctx): QuizSource[] {
    const q = query?.trim().toLowerCase() ?? "";
    return ctx.state.categories
      .filter((c) => c.status === "published")
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .slice(0, 40)
      .map((c) => ({
        id: c.id,
        title: c.name,
        subtitle: `${ctx.state.themes.find((t) => t.id === c.themeId)?.name ?? ""} · ${c.levelsLabel}`,
        kind: blockKind(c.type),
      }));
  },

  "teacher.quiz.create"({ classId, title }, ctx) {
    const cls = ownClass(ctx, classId);
    const quiz: QuizRow = {
      id: newId("qz"),
      teacherId: ctx.user.id,
      classId: cls.id,
      className: cls.name,
      title,
      status: "draft",
      scheduledAt: null,
      settings: { ...DEFAULT_QUIZ_SETTINGS, mode: cls.teams.length >= 2 ? "team" : "individual" },
      blocks: [],
    };
    ctx.state.quizzes.push(quiz);
    return toQuiz(quiz);
  },

  "teacher.quiz.update"(input, ctx) {
    const quiz = ownQuiz(ctx, input.quizId);
    if (quiz.status === "live" || quiz.status === "done") throw new ApiError("conflict", "Ce quiz ne peut plus être modifié");
    if (input.title !== undefined) quiz.title = input.title;
    if (input.settings !== undefined) {
      const cls = ownClass(ctx, quiz.classId);
      if (input.settings.mode === "team" && input.settings.teams === "permanent" && cls.teams.length < 2) {
        throw new ApiError("validation", "Créez au moins deux équipes permanentes dans la classe");
      }
      quiz.settings = input.settings;
    }
    if (input.blocks !== undefined) {
      const known = new Set(ctx.state.categories.map((c) => c.id));
      if (input.blocks.some((b) => !known.has(b.sourceId))) throw new ApiError("validation", "Source de question inconnue");
      quiz.blocks = input.blocks;
    }
    if (input.scheduledAt !== undefined) {
      quiz.scheduledAt = input.scheduledAt;
      if (quiz.status === "draft" && input.scheduledAt !== null) quiz.status = "scheduled";
    }
    return toQuiz(quiz);
  },

  "teacher.quiz.open"({ quizId }, ctx) {
    const quiz = ownQuiz(ctx, quizId);
    if (!quiz.blocks.length) throw new ApiError("validation", "Ajoutez au moins une question");
    if (quiz.status === "done") throw new ApiError("conflict", "Ce quiz est terminé");
    if (quiz.status !== "live") quiz.status = "open";
    return toQuiz(quiz);
  },
};
