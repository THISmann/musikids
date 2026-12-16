import { ApiError } from "../../ApiClient";
import type { Cell, Correction, Homework } from "../../contracts/homework";
import type { QuizBlock } from "../../contracts/quiz";
import { DEFAULT_QUIZ_SETTINGS, generateResults } from "../seed/teaching";
import type { CorrectionRow, HomeworkRow, ResultsRow } from "../state";
import { newId, notFound, ownClass, type Ctx, type Handlers } from "./context";

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export function toHomework(row: HomeworkRow): Homework {
  const { teacherId: _t, audienceIds: _a, ...homework } = row;
  return homework;
}

function toCorrection(row: CorrectionRow): Correction {
  const { teacherId: _t, review: _r, ...correction } = row;
  return correction;
}

function ownHomework(ctx: Ctx, id: string): HomeworkRow {
  return ctx.state.homework.find((h) => h.id === id && h.teacherId === ctx.user.id) ?? notFound("Devoir");
}

function cellOf(points: number | null): Cell {
  if (points === null) return null;
  return points >= 4 ? "ok" : points >= 2 ? "partial" : "wrong";
}

function resultsRow(ctx: Ctx, homework: HomeworkRow): ResultsRow {
  let row = ctx.state.results.find((r) => r.homeworkId === homework.id);
  if (!row) {
    row = generateResults(homework, ctx.state.students);
    ctx.state.results.push(row);
  }
  return row;
}

function effectivePoints(row: ResultsRow["rows"][number]): (number | null)[] {
  return row.points.map((p, q) => row.overrides[String(q)]?.score ?? p);
}

function scoreOf(points: (number | null)[]): number {
  const done = points.filter((p): p is number => p !== null);
  return done.length ? Math.round((done.reduce((a, b) => a + b, 0) / (done.length * 4)) * 100) : 0;
}

type HomeworkEndpoints =
  | "teacher.assign"
  | "teacher.homework.list"
  | "teacher.homework.results"
  | "teacher.homework.override"
  | "teacher.homework.redo"
  | "teacher.corrections"
  | "teacher.correction.publish";

export const homeworkHandlers: Handlers<HomeworkEndpoints> = {
  "teacher.assign"(input, ctx) {
    const cls = ownClass(ctx, input.classId);
    const group = input.groupId ? cls.groups.find((g) => g.id === input.groupId) : null;
    if (input.groupId && !group) throw new ApiError("not_found", "Groupe introuvable");

    const names = input.items.map((item) => {
      if (item.type === "category") {
        const c = ctx.state.categories.find((x) => x.id === item.id && x.status === "published");
        if (!c) throw new ApiError("not_found", "Catégorie introuvable");
        ctx.state.lastGiven[`${ctx.user.id}:${c.id}`] = `Donnée à ${cls.name} · ${MONTHS[new Date(ctx.now).getMonth()] ?? ""}`;
        return { name: c.name, sourceId: c.id, type: c.type };
      }
      if (item.type === "exercise") {
        const e = ctx.state.exercises.find((x) => x.id === item.id && x.status === "published");
        if (!e) throw new ApiError("not_found", "Exercice introuvable");
        if (!e.usage.includes(cls.name)) e.usage.push(cls.name);
        return { name: e.title, sourceId: e.categoryId, type: e.type };
      }
      const step = ctx.state.roadmaps.flatMap((r) => r.stepsList).find((s) => s.courseId === item.id);
      if (!step) throw new ApiError("not_found", "Cours introuvable");
      return { name: `Cours « ${step.title} »`, sourceId: step.id, type: "course" };
    });
    const first = names[0];
    if (!first) throw new ApiError("validation", "Rien à donner");
    const title = names.length > 1 ? `${first.name} + ${String(names.length - 1)}` : first.name;
    const audienceIds = group ? group.memberIds : cls.studentIds;
    const audienceLabel = group ? `Groupe « ${group.name} »` : cls.name;

    if (input.form === "live" || input.form === "team") {
      const blocks: QuizBlock[] = names.map((n, i) => ({
        id: `b${String(i + 1)}`,
        sourceId: n.sourceId,
        kind: n.type.includes("interval") ? "interval" : n.type.startsWith("note_") ? "naming" : n.type.includes("dictation") ? "dictation" : n.type.includes("clap") ? "clapback" : "duration",
        icon: n.type.startsWith("note_") ? "edit" : "headphones",
        title: n.name.slice(0, 80),
        detail: `Niveaux ${input.levels.join(", ")}`,
        count: Math.max(1, Math.min(5, Math.round(input.questionCount / names.length))),
        seconds: 20,
        points: 100,
      }));
      const quiz = {
        id: newId("qz"),
        teacherId: ctx.user.id,
        classId: cls.id,
        className: cls.name,
        title: title.slice(0, 80),
        status: input.draft ? ("draft" as const) : ("scheduled" as const),
        scheduledAt: input.publishAt,
        settings: { ...DEFAULT_QUIZ_SETTINGS, mode: input.form === "team" ? ("team" as const) : ("individual" as const) },
        blocks,
      };
      ctx.state.quizzes.push(quiz);
      return { homeworkId: null, quizId: quiz.id };
    }

    const status = input.draft ? "draft" : input.publishAt > ctx.now + 60_000 ? "scheduled" : "active";
    const homework: HomeworkRow = {
      id: newId("hw"),
      teacherId: ctx.user.id,
      title: title.slice(0, 100),
      subtitle: `${input.form === "recording" ? "Enregistrement" : input.form === "workshop" ? "Atelier" : "Devoir"} · ${String(input.questionCount)} questions · ${String(input.attempts)} essai${input.attempts > 1 ? "s" : ""}`,
      kind: input.form === "recording" ? "recording" : input.items.length > 1 ? "series" : input.items[0]?.type === "course" ? "course" : input.items[0]?.type === "exercise" ? "exercise" : "category",
      classId: cls.id,
      audienceLabel,
      audienceIds,
      publishAt: input.publishAt,
      dueAt: input.dueAt,
      submitted: 0,
      expected: audienceIds.length,
      toCorrect: 0,
      autoCorrected: input.form !== "recording",
      status,
      hasResults: false,
    };
    ctx.state.homework.push(homework);
    return { homeworkId: homework.id, quizId: null };
  },

  "teacher.homework.list"({ classId }, ctx) {
    if (classId) ownClass(ctx, classId);
    const all = ctx.state.homework.filter((h) => h.teacherId === ctx.user.id && (!classId || h.classId === classId));
    const counts = { active: 0, scheduled: 0, done: 0, draft: 0 };
    for (const h of all) counts[h.status] += 1;
    return {
      items: all.sort((a, b) => (a.status === "done" ? b.dueAt - a.dueAt : a.dueAt - b.dueAt)).map(toHomework),
      counts,
    };
  },

  "teacher.homework.results"({ homeworkId }, ctx) {
    const homework = ownHomework(ctx, homeworkId);
    if (!homework.hasResults) throw new ApiError("not_found", "Pas encore de résultats pour ce devoir");
    const row = resultsRow(ctx, homework);
    const rows = row.rows.map((r) => {
      const s = ctx.state.students.find((x) => x.id === r.studentId);
      const points = effectivePoints(r);
      return {
        studentId: r.studentId,
        firstName: s?.firstName ?? "?",
        tone: s?.tone ?? ("grey" as const),
        cells: points.map(cellOf),
        score: scoreOf(points),
        overrides: r.overrides,
      };
    });
    const submitted = rows.filter((r) => r.cells.some((c) => c !== null));
    return {
      homework: toHomework(homework),
      levelId: row.levelId,
      kpis: {
        average: submitted.length ? Math.round(submitted.reduce((a, r) => a + r.score, 0) / submitted.length) : 0,
        worstNote: row.worstNote,
        avgMinutes: row.avgMinutes,
      },
      rows,
      insight: row.insight,
    };
  },

  "teacher.homework.override"(input, ctx) {
    const homework = ownHomework(ctx, input.homeworkId);
    if (!homework.hasResults) throw new ApiError("not_found", "Pas de résultats");
    if (input.score > 4) throw new ApiError("validation", "4 notes au plus par portée");
    const row = resultsRow(ctx, homework).rows.find((r) => r.studentId === input.studentId);
    if (!row) throw new ApiError("not_found", "Élève introuvable");
    if (input.question >= row.points.length || row.points[input.question] === null) {
      throw new ApiError("validation", "Question non rendue");
    }
    row.overrides[String(input.question)] = { score: input.score, reason: input.reason };
    return { ok: true };
  },

  "teacher.homework.redo"({ homeworkId }, ctx) {
    const homework = ownHomework(ctx, homeworkId);
    const row = resultsRow(ctx, homework);
    const weak = row.rows.filter((r) => scoreOf(effectivePoints(r)) < 70).map((r) => r.studentId);
    if (!weak.length) throw new ApiError("conflict", "Tous les élèves ont plus de 70 % : rien à refaire");
    const redo: HomeworkRow = {
      ...homework,
      id: newId("hw"),
      title: `À refaire · ${homework.title}`.slice(0, 100),
      subtitle: "Questions manquées uniquement",
      audienceIds: weak,
      audienceLabel: `${String(weak.length)} élève${weak.length > 1 ? "s" : ""}`,
      publishAt: ctx.now,
      dueAt: ctx.now + 5 * 86_400_000,
      submitted: 0,
      expected: weak.length,
      toCorrect: 0,
      status: "active",
      hasResults: false,
    };
    ctx.state.homework.push(redo);
    return { homeworkId: redo.id };
  },

  "teacher.corrections"(_input, ctx) {
    const mine = ctx.state.corrections.filter((c) => c.teacherId === ctx.user.id);
    return {
      pending: mine.filter((c) => c.status === "pending").sort((a, b) => a.submittedAt - b.submittedAt).map(toCorrection),
      doneCount: mine.filter((c) => c.status !== "pending").length,
    };
  },

  "teacher.correction.publish"(input, ctx) {
    const correction = ctx.state.corrections.find((c) => c.id === input.correctionId && c.teacherId === ctx.user.id) ?? notFound("Rendu");
    if (correction.status !== "pending") throw new ApiError("conflict", "Ce rendu a déjà été corrigé");
    const unknown = Object.keys(input.skills).filter((k) => !correction.skills.includes(k));
    if (unknown.length) throw new ApiError("validation", "Compétence inconnue");
    if (input.outcome === "published" && Object.keys(input.skills).length < correction.skills.length) {
      throw new ApiError("validation", "Évaluez chaque compétence avant de publier");
    }
    correction.status = input.outcome;
    correction.review = input;
    const homework = ctx.state.homework.find((h) => h.id === correction.homeworkId);
    if (homework) homework.toCorrect = Math.max(0, homework.toCorrect - 1);
    return { ok: true };
  },
};
