import type { CategoryDetail, CategorySummary, Exercise } from "@musikids/contracts/staff/catalog";
import type { endpoints } from "@musikids/contracts/staff/endpoints";
import type { QuizBlock, QuizSource } from "@musikids/contracts/staff/quiz";
import type { RoadmapTrackingBase } from "@musikids/contracts/internal";
import type { CategoryRow, ExerciseRow, ThemeRow } from "@musikids/demo-data/staff/state";
import type { HandlerMap } from "@musikids/service-kit/endpoints";
import { notFound } from "@musikids/service-kit/errors";
import type { Ctx } from "./context";
import type { ContentState } from "./state";

function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Ce que voit l'utilisateur : le professeur, les contenus publiés ; l'administrateur, tout. */
interface CatalogView {
  admin: boolean;
  themes: ThemeRow[];
  categories: CategoryRow[];
  exercises: ExerciseRow[];
  favorites: Set<string>;
  lastGiven: Map<string, string>;
}

async function view(ctx: Ctx): Promise<CatalogView> {
  const [themes, categories, exercises, favorites, lastGiven] = await Promise.all([
    ctx.s.themes(),
    ctx.s.categories(),
    ctx.s.exercises(),
    ctx.s.favorites(ctx.principal.id),
    ctx.s.lastGiven(ctx.principal.id),
  ]);
  return {
    admin: ctx.principal.role === "admin",
    themes,
    categories,
    exercises,
    favorites: new Set(favorites.categoryIds),
    lastGiven: new Map(lastGiven.map((r) => [r.id.slice(r.teacherId.length + 1), r.label])),
  };
}

function visibleCategory(v: CatalogView, c: CategoryRow): boolean {
  return v.admin || c.status === "published";
}

function visibleExercises(v: CatalogView, categoryId: string): ExerciseRow[] {
  return v.exercises.filter((e) => e.categoryId === categoryId && (v.admin || e.status === "published"));
}

function categorySummary(v: CatalogView, c: CategoryRow): CategorySummary {
  return {
    id: c.id,
    themeId: c.themeId,
    themeName: v.themes.find((t) => t.id === c.themeId)?.name ?? "",
    name: c.name,
    summary: c.summary,
    tone: c.tone,
    levelsLabel: c.levelsLabel,
    exerciseCount: visibleExercises(v, c.id).length,
    favorite: v.favorites.has(c.id),
    lastGiven: v.lastGiven.get(c.id) ?? null,
    ages: c.ages,
    answerType: c.answerType,
    minutes: c.minutes,
    instruments: c.instruments,
  };
}

function toExercise(e: ExerciseRow): Exercise {
  return { id: e.id, categoryId: e.categoryId, level: e.level, title: e.title, detail: e.detail, questions: e.questions, usage: e.usage, preview: e.preview, status: e.status };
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

/** Suivi d'une feuille de route sans les élèves : `classroom` y ajoute les positions. */
export async function trackingBase(s: ContentState, roadmapId: string): Promise<RoadmapTrackingBase> {
  const roadmap = (await s.roadmaps()).find((r) => r.id === roadmapId) ?? notFound("Feuille de route");
  const categories = await s.categories();
  const fallback = categories.filter((c) => c.status === "published");
  return {
    roadmap: {
      id: roadmap.id,
      name: `Solfège · ${roadmap.name}`,
      version: roadmap.version ?? 1,
      passScore: roadmap.passScore,
      quizLength: roadmap.quizLength,
      steps: roadmap.stepsList.map((st, i) => ({ n: i + 1, title: st.title })),
    },
    details: roadmap.stepsList.map((st, i) => {
      const n = i + 1;
      const recommended = (RECOMMENDED[n] ?? [0, 1, 2].map((k): [string, string] => [fallback[(n * 3 + k) % fallback.length]?.id ?? "", "Niveau 1"]))
        .map(([categoryId, subtitle]) => {
          const c = categories.find((x) => x.id === categoryId);
          return c ? { categoryId: c.id, title: c.name, subtitle } : null;
        })
        .filter((r) => r !== null);
      return {
        step: n,
        course: `${String(st.activities)} activités`,
        firstTryRate: n === 7 ? 64 : 60 + ((n * 13) % 30),
        avgAttempts: n === 7 ? 1.8 : Math.round((1.2 + ((n * 7) % 9) / 10) * 10) / 10,
        worstQuestion: n === 7 ? "Q4 · Quelle note dure 4 temps ?" : `Q${String(1 + (n % 9))}`,
        recommended,
      };
    }),
  };
}

type CatalogEndpoints = "catalog.themes" | "catalog.categories" | "catalog.category" | "catalog.favorite" | "teacher.quiz.sources";

export const catalogHandlers: HandlerMap<typeof endpoints, CatalogEndpoints, Ctx> = {
  async "catalog.themes"(_input, ctx) {
    const v = await view(ctx);
    return [...v.themes]
      .sort((a, b) => a.order - b.order)
      .map((t) => ({
        id: t.id,
        name: t.name,
        categories: v.categories
          .filter((c) => c.themeId === t.id && visibleCategory(v, c))
          .sort((a, b) => a.order - b.order)
          .map((c) => ({ id: c.id, name: c.name })),
      }));
  },

  async "catalog.categories"(input, ctx) {
    const v = await view(ctx);
    const query = input.query ? normalize(input.query.trim()) : "";
    const range = input.age && input.age !== "all" ? AGE_RANGES[input.age] : undefined;
    return v.categories
      .filter((c) => visibleCategory(v, c))
      .filter((c) => !input.themeId || c.themeId === input.themeId)
      .filter((c) => !input.favorites || v.favorites.has(c.id))
      .filter((c) => !query || normalize(`${c.name} ${c.summary}`).includes(query))
      .filter((c) => !range || (c.ages[0] <= range[1] && c.ages[1] >= range[0]))
      .sort((a, b) => a.order - b.order)
      .map((c) => categorySummary(v, c));
  },

  async "catalog.category"({ categoryId }, ctx): Promise<CategoryDetail> {
    const v = await view(ctx);
    const c = v.categories.find((x) => x.id === categoryId && visibleCategory(v, x)) ?? notFound("Catégorie");
    return {
      ...categorySummary(v, c),
      description: c.description,
      keyboard: c.keyboard,
      version: c.version,
      status: c.status,
      exercises: visibleExercises(v, c.id)
        .sort((a, b) => a.level - b.level)
        .map(toExercise),
    };
  },

  async "catalog.favorite"({ categoryId, favorite }, ctx) {
    if (!(await ctx.s.categories()).some((c) => c.id === categoryId)) notFound("Catégorie");
    const row = await ctx.s.favorites(ctx.principal.id);
    const list = new Set(row.categoryIds);
    if (favorite) list.add(categoryId);
    else list.delete(categoryId);
    row.categoryIds = [...list];
    return { ok: true };
  },

  async "teacher.quiz.sources"({ query }, ctx): Promise<QuizSource[]> {
    const q = query?.trim().toLowerCase() ?? "";
    const [themes, categories] = await Promise.all([ctx.s.themes(), ctx.s.categories()]);
    return categories
      .filter((c) => c.status === "published")
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .slice(0, 40)
      .map((c) => ({
        id: c.id,
        title: c.name,
        subtitle: `${themes.find((t) => t.id === c.themeId)?.name ?? ""} · ${c.levelsLabel}`,
        kind: blockKind(c.type),
      }));
  },
};
