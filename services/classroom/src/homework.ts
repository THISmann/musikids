import { AssignResolvedSchema } from "@musikids/contracts/internal";
import type { endpoints } from "@musikids/contracts/staff/endpoints";
import type { Cell, Correction, Homework } from "@musikids/contracts/staff/homework";
import type { QuizBlock } from "@musikids/contracts/staff/quiz";
import { DEFAULT_QUIZ_SETTINGS, generateResults } from "@musikids/demo-data/staff/teaching";
import type { CorrectionRow, QuizRow, ResultsRow, StudentRow } from "@musikids/demo-data/staff/state";
import type { HandlerMap } from "@musikids/service-kit/endpoints";
import { HttpError, notFound } from "@musikids/service-kit/errors";
import { newId } from "@musikids/service-kit/ids";
import { ownClass, teacherDisplayName, type Ctx } from "./context";
import type { HomeworkDoc, ResultsDoc } from "./state";

export function toHomework(row: HomeworkDoc): Homework {
  const { teacherId: _t, audienceIds: _a, studentPath: _p, ...homework } = row;
  return homework;
}

function toCorrection(row: CorrectionRow): Correction {
  const { teacherId: _t, review: _r, ...correction } = row;
  return correction;
}

async function ownHomework(ctx: Ctx, id: string): Promise<HomeworkDoc> {
  return (await ctx.s.homeworkOf(ctx.principal.id)).find((h) => h.id === id) ?? notFound("Devoir");
}

function cellOf(points: number | null): Cell {
  if (points === null) return null;
  return points >= 4 ? "ok" : points >= 2 ? "partial" : "wrong";
}

/** Grille de résultats : générée à la première consultation à partir des niveaux des élèves. */
async function resultsRow(ctx: Ctx, homework: HomeworkDoc): Promise<ResultsDoc> {
  const rows = await ctx.s.results(homework.id);
  let row = rows[0];
  if (!row) {
    const people = await ctx.people.students(homework.audienceIds);
    const students = homework.audienceIds
      .map((id) => people.get(id))
      .filter((s) => s !== undefined)
      .map((s) => ({ id: s.id, firstName: s.firstName, skills: s.skills }) as StudentRow);
    row = { id: homework.id, ...generateResults(homework, students) };
    rows.push(row);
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

export function blockKind(type: string): QuizBlock["kind"] {
  return type.includes("interval")
    ? "interval"
    : type.startsWith("note_")
      ? "naming"
      : type.includes("dictation")
        ? "dictation"
        : type.includes("clap")
          ? "clapback"
          : "duration";
}

/** Exercice de la PWA qui correspond au type de contenu donné (devoir interactif). */
function studentPathFor(type: string, homeworkId: string): string | null {
  const base = type.includes("interval")
    ? "/exercice/oreille/intervals"
    : type.includes("chord")
      ? "/exercice/oreille/chords"
      : type.startsWith("note_")
        ? "/exercice/lecture-notes?clef=treble"
        : type.includes("clap") || type.startsWith("rhythm")
          ? "/exercice/clapback?card=1"
          : type.includes("dictation")
            ? "/exercice/dictee"
            : null;
  return base ? `${base}${base.includes("?") ? "&" : "?"}homework=${homeworkId}` : null;
}

type HomeworkEndpoints =
  | "teacher.assign"
  | "teacher.homework.list"
  | "teacher.homework.results"
  | "teacher.homework.override"
  | "teacher.homework.redo"
  | "teacher.corrections"
  | "teacher.correction.publish";

/** Ces lectures créent la grille de résultats à la première ouverture. */
export const MATERIALIZING_GETS = new Set(["teacher.homework.results"]);

export const homeworkHandlers: HandlerMap<typeof endpoints, HomeworkEndpoints, Ctx> = {
  async "teacher.assign"(input, ctx) {
    const cls = await ownClass(ctx, input.classId);
    const group = input.groupId ? cls.groups.find((g) => g.id === input.groupId) : null;
    if (input.groupId && !group) notFound("Groupe");

    const { names } = await ctx.deps.content.post("/internal/assign/resolve", AssignResolvedSchema, { teacherId: ctx.principal.id, className: cls.name, items: input.items }, ctx.requestId);
    const first = names[0];
    if (!first) throw new HttpError("validation", "Rien à donner");
    const title = names.length > 1 ? `${first.name} + ${String(names.length - 1)}` : first.name;
    const audienceIds = group ? group.memberIds : cls.studentIds;
    const audienceLabel = group ? `Groupe « ${group.name} »` : cls.name;

    if (input.form === "live" || input.form === "team") {
      const blocks: QuizBlock[] = names.map((n, i) => ({
        id: `b${String(i + 1)}`,
        sourceId: n.sourceId,
        kind: blockKind(n.type),
        icon: n.type.startsWith("note_") ? "edit" : "headphones",
        title: n.name.slice(0, 80),
        detail: `Niveaux ${input.levels.join(", ")}`,
        count: Math.max(1, Math.min(5, Math.round(input.questionCount / names.length))),
        seconds: 20,
        points: 100,
      }));
      const quiz: QuizRow = {
        id: newId("qz"),
        teacherId: ctx.principal.id,
        classId: cls.id,
        className: cls.name,
        title: title.slice(0, 80),
        status: input.draft ? "draft" : "scheduled",
        scheduledAt: input.publishAt,
        settings: { ...DEFAULT_QUIZ_SETTINGS, mode: input.form === "team" ? "team" : "individual" },
        blocks,
      };
      (await ctx.s.quizzesOf(ctx.principal.id)).push(quiz);
      return { homeworkId: null, quizId: quiz.id };
    }

    const status = input.draft ? "draft" : input.publishAt > ctx.now + 60_000 ? "scheduled" : "active";
    const id = newId("hw");
    const homework: HomeworkDoc = {
      id,
      teacherId: ctx.principal.id,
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
      studentPath: input.form === "recording" ? null : studentPathFor(first.type, id),
      attempts: input.attempts,
    };
    (await ctx.s.homeworkOf(ctx.principal.id)).push(homework);
    if (status !== "draft") {
      await ctx.s.bumpStats(audienceIds, { total: 1 });
      if (status === "active") {
        const teacher = await teacherDisplayName(ctx, ctx.principal.id);
        for (const studentId of audienceIds) {
          (await ctx.s.notifications(studentId)).push({ id: newId("n"), studentId, text: `Nouveau devoir de ${teacher}`.slice(0, 120), detail: homework.title.slice(0, 120), at: ctx.now });
        }
      }
    }
    return { homeworkId: homework.id, quizId: null };
  },

  async "teacher.homework.list"({ classId }, ctx) {
    if (classId) await ownClass(ctx, classId);
    const all = (await ctx.s.homeworkOf(ctx.principal.id)).filter((h) => !classId || h.classId === classId);
    const counts = { active: 0, scheduled: 0, done: 0, draft: 0 };
    for (const h of all) counts[h.status] += 1;
    return {
      items: [...all].sort((a, b) => (a.status === "done" ? b.dueAt - a.dueAt : a.dueAt - b.dueAt)).map(toHomework),
      counts,
    };
  },

  async "teacher.homework.results"({ homeworkId }, ctx) {
    const homework = await ownHomework(ctx, homeworkId);
    if (!homework.hasResults) throw new HttpError("not_found", "Pas encore de résultats pour ce devoir");
    const row = await resultsRow(ctx, homework);
    const people = await ctx.people.students(row.rows.map((r) => r.studentId));
    const rows = row.rows.map((r) => {
      const s = people.get(r.studentId);
      const points = effectivePoints(r);
      return { studentId: r.studentId, firstName: s?.firstName ?? "?", tone: s?.tone ?? ("grey" as const), cells: points.map(cellOf), score: scoreOf(points), overrides: r.overrides };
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

  async "teacher.homework.override"(input, ctx) {
    const homework = await ownHomework(ctx, input.homeworkId);
    if (!homework.hasResults) throw new HttpError("not_found", "Pas de résultats");
    if (input.score > 4) throw new HttpError("validation", "4 notes au plus par portée");
    const row = (await resultsRow(ctx, homework)).rows.find((r) => r.studentId === input.studentId) ?? notFound("Élève");
    if (input.question >= row.points.length || row.points[input.question] === null) {
      throw new HttpError("validation", "Question non rendue");
    }
    row.overrides[String(input.question)] = { score: input.score, reason: input.reason };
    return { ok: true };
  },

  async "teacher.homework.redo"({ homeworkId }, ctx) {
    const homework = await ownHomework(ctx, homeworkId);
    const row = await resultsRow(ctx, homework);
    const weak = row.rows.filter((r) => scoreOf(effectivePoints(r)) < 70).map((r) => r.studentId);
    if (!weak.length) throw new HttpError("conflict", "Tous les élèves ont plus de 70 % : rien à refaire");
    const redo: HomeworkDoc = {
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
    (await ctx.s.homeworkOf(ctx.principal.id)).push(redo);
    await ctx.s.bumpStats(weak, { total: 1 });
    return { homeworkId: redo.id };
  },

  async "teacher.corrections"(_input, ctx) {
    const mine = await ctx.s.correctionsOf(ctx.principal.id);
    return {
      pending: mine
        .filter((c) => c.status === "pending")
        .sort((a, b) => a.submittedAt - b.submittedAt)
        .map(toCorrection),
      doneCount: mine.filter((c) => c.status !== "pending").length,
    };
  },

  async "teacher.correction.publish"(input, ctx) {
    const correction = (await ctx.s.correctionsOf(ctx.principal.id)).find((c) => c.id === input.correctionId) ?? notFound("Rendu");
    if (correction.status !== "pending") throw new HttpError("conflict", "Ce rendu a déjà été corrigé");
    const unknown = Object.keys(input.skills).filter((k) => !correction.skills.includes(k));
    if (unknown.length) throw new HttpError("validation", "Compétence inconnue");
    if (input.outcome === "published" && Object.keys(input.skills).length < correction.skills.length) {
      throw new HttpError("validation", "Évaluez chaque compétence avant de publier");
    }
    correction.status = input.outcome;
    correction.review = input;
    const homework = (await ctx.s.homeworkOf(ctx.principal.id)).find((h) => h.id === correction.homeworkId);
    if (homework) homework.toCorrect = Math.max(0, homework.toCorrect - 1);
    const teacher = await teacherDisplayName(ctx, ctx.principal.id);
    (await ctx.s.notifications(correction.studentId)).push({
      id: newId("n"),
      studentId: correction.studentId,
      text: (input.outcome === "published" ? `${teacher} a corrigé ton devoir` : `${teacher} te demande de refaire ton devoir`).slice(0, 120),
      detail: correction.homeworkTitle.slice(0, 120),
      at: ctx.now,
    });
    return { ok: true };
  },
};
