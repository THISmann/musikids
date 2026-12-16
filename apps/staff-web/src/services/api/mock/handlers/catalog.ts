import { ApiError } from "../../ApiClient";
import type { CategoryDetail, CategorySummary, Exercise } from "../../contracts/catalog";
import type { CategoryRow, ExerciseRow } from "../state";
import { daysSince, ownClass, type Ctx, type Handlers } from "./context";

function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Le professeur ne voit que les contenus publiés ; l'administrateur voit tout. */
function visibleCategory(ctx: Ctx, c: CategoryRow): boolean {
  return ctx.user.role === "admin" || c.status === "published";
}

function visibleExercises(ctx: Ctx, categoryId: string): ExerciseRow[] {
  return ctx.state.exercises.filter((e) => e.categoryId === categoryId && (ctx.user.role === "admin" || e.status === "published"));
}

export function categorySummary(ctx: Ctx, c: CategoryRow): CategorySummary {
  const theme = ctx.state.themes.find((t) => t.id === c.themeId);
  return {
    id: c.id,
    themeId: c.themeId,
    themeName: theme?.name ?? "",
    name: c.name,
    summary: c.summary,
    tone: c.tone,
    levelsLabel: c.levelsLabel,
    exerciseCount: visibleExercises(ctx, c.id).length,
    favorite: (ctx.state.favorites[ctx.user.id] ?? []).includes(c.id),
    lastGiven: ctx.state.lastGiven[`${ctx.user.id}:${c.id}`] ?? null,
    ages: c.ages,
    answerType: c.answerType,
    minutes: c.minutes,
    instruments: c.instruments,
  };
}

export function toExercise(e: ExerciseRow): Exercise {
  return {
    id: e.id,
    categoryId: e.categoryId,
    level: e.level,
    title: e.title,
    detail: e.detail,
    questions: e.questions,
    usage: e.usage,
    preview: e.preview,
    status: e.status,
  };
}

const AGE_RANGES: Record<string, [number, number]> = { "5-7": [5, 7], "7-9": [7, 9], "8-12": [8, 12], "10+": [10, 18] };

const RECOMMENDED: Record<number, [string, string][]> = {
  7: [
    ["long-court", "Écoute · niveau 2"],
    ["dictee-rythmique", "Blanches et rondes"],
    ["clapback-une-main", "Carte 2 · lignes 1 à 5"],
  ],
  8: [
    ["nom-fa", "Niveau 1 · premiers repères"],
    ["placer-note", "Clé de fa"],
    ["lecture-chrono", "30 secondes"],
  ],
};

type CatalogEndpoints = "catalog.themes" | "catalog.categories" | "catalog.category" | "catalog.favorite" | "teacher.roadmap";

export const catalogHandlers: Handlers<CatalogEndpoints> = {
  "catalog.themes"(_input, ctx) {
    return [...ctx.state.themes]
      .sort((a, b) => a.order - b.order)
      .map((t) => ({
        id: t.id,
        name: t.name,
        categories: ctx.state.categories
          .filter((c) => c.themeId === t.id && visibleCategory(ctx, c))
          .sort((a, b) => a.order - b.order)
          .map((c) => ({ id: c.id, name: c.name })),
      }));
  },

  "catalog.categories"(input, ctx) {
    const favorites = ctx.state.favorites[ctx.user.id] ?? [];
    const query = input.query ? normalize(input.query.trim()) : "";
    const range = input.age && input.age !== "all" ? AGE_RANGES[input.age] : undefined;
    return ctx.state.categories
      .filter((c) => visibleCategory(ctx, c))
      .filter((c) => !input.themeId || c.themeId === input.themeId)
      .filter((c) => !input.favorites || favorites.includes(c.id))
      .filter((c) => !query || normalize(`${c.name} ${c.summary}`).includes(query))
      .filter((c) => !range || (c.ages[0] <= range[1] && c.ages[1] >= range[0]))
      .sort((a, b) => a.order - b.order)
      .map((c) => categorySummary(ctx, c));
  },

  "catalog.category"({ categoryId }, ctx): CategoryDetail {
    const c = ctx.state.categories.find((x) => x.id === categoryId && visibleCategory(ctx, x));
    if (!c) throw new ApiError("not_found", "Catégorie introuvable");
    return {
      ...categorySummary(ctx, c),
      description: c.description,
      keyboard: c.keyboard,
      version: c.version,
      status: c.status,
      exercises: visibleExercises(ctx, c.id)
        .sort((a, b) => a.level - b.level)
        .map(toExercise),
    };
  },

  "catalog.favorite"({ categoryId, favorite }, ctx) {
    if (!ctx.state.categories.some((c) => c.id === categoryId)) throw new ApiError("not_found", "Catégorie introuvable");
    const list = new Set(ctx.state.favorites[ctx.user.id] ?? []);
    if (favorite) list.add(categoryId);
    else list.delete(categoryId);
    ctx.state.favorites[ctx.user.id] = [...list];
    return { ok: true };
  },

  "teacher.roadmap"({ roadmapId, classId }, ctx) {
    const cls = ownClass(ctx, classId);
    const roadmap = ctx.state.roadmaps.find((r) => r.id === roadmapId);
    if (!roadmap || cls.roadmapId !== roadmapId) throw new ApiError("not_found", "Feuille de route introuvable");
    const students = cls.studentIds.map((id) => ctx.state.students.find((s) => s.id === id)).filter((s) => s !== undefined);
    const steps = roadmap.stepsList.map((s, i) => ({ n: i + 1, title: s.title }));
    const fallback = ctx.state.categories.filter((c) => c.status === "published");
    return {
      roadmap: {
        id: roadmap.id,
        name: `Solfège · ${roadmap.name}`,
        version: roadmap.version ?? 1,
        passScore: roadmap.passScore,
        quizLength: roadmap.quizLength,
        steps,
      },
      className: cls.name,
      positions: steps.map((s) => ({
        step: s.n,
        students: students
          .filter((st) => st.step === s.n)
          .map((st) => ({ id: st.id, firstName: st.firstName, tone: st.tone, days: daysSince(ctx.now, st.lastActivityAt) })),
      })),
      details: roadmap.stepsList.map((s, i) => {
        const n = i + 1;
        const recommended = (RECOMMENDED[n] ?? [0, 1, 2].map((k): [string, string] => [fallback[(n * 3 + k) % fallback.length]?.id ?? "", "Niveau 1"]))
          .map(([categoryId, subtitle]) => {
            const c = ctx.state.categories.find((x) => x.id === categoryId);
            return c ? { categoryId: c.id, title: c.name, subtitle } : null;
          })
          .filter((r) => r !== null);
        return {
          step: n,
          course: `${String(s.activities)} activités`,
          firstTryRate: n === 7 ? 64 : 60 + ((n * 13) % 30),
          avgAttempts: n === 7 ? 1.8 : Math.round((1.2 + ((n * 7) % 9) / 10) * 10) / 10,
          worstQuestion: n === 7 ? "Q4 · Quelle note dure 4 temps ?" : `Q${String(1 + (n % 9))}`,
          recommended,
        };
      }),
    };
  },
};
