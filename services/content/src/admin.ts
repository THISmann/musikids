import {
  FIGURE_BEATS,
  type AdminTheme,
  type Course,
  type QuestionBank,
  type Roadmap,
  type RoadmapStepEdit,
  type RoadmapSummary,
} from "@musikids/contracts/staff/admin";
import type { endpoints } from "@musikids/contracts/staff/endpoints";
import { defaultActivities, defaultQuestions } from "@musikids/demo-data/staff/admin";
import { shortName } from "@musikids/service-kit/auth";
import type { HandlerMap } from "@musikids/service-kit/endpoints";
import { HttpError, notFound } from "@musikids/service-kit/errors";
import { newId } from "@musikids/service-kit/ids";
import { z } from "zod";
import { journal, type Ctx } from "./context";
import type { ContentState } from "./state";

/* ---------- Feuilles de route ---------- */

function toSummary(r: Roadmap): RoadmapSummary {
  return {
    id: r.id,
    module: r.module,
    name: r.name,
    subtitle: r.subtitle,
    steps: r.stepsList.length,
    version: r.version,
    draftVersion: r.draftVersion,
    status: r.status,
    activeStudents: r.activeStudents,
    passScore: r.passScore,
    quizLength: r.quizLength,
    guestAccess: r.guestAccess,
    updatedBy: r.updatedBy,
    updatedAt: r.updatedAt,
  };
}

function withCount(r: Roadmap): Roadmap {
  return { ...r, steps: r.stepsList.length };
}

async function roadmap(ctx: Ctx, id: string): Promise<Roadmap> {
  return (await ctx.s.roadmaps()).find((r) => r.id === id) ?? notFound("Feuille de route");
}

/** Toute modification d'une version publiée ouvre (ou complète) un brouillon. */
function touch(ctx: Ctx, r: Roadmap, change: Roadmap["changes"][number]) {
  if (r.status === "archived") throw new HttpError("conflict", "Feuille de route archivée : dupliquez-la pour la modifier");
  r.draftVersion ??= (r.version ?? 0) + 1;
  r.changes.push(change);
  r.updatedAt = ctx.now;
  r.updatedBy = shortName(ctx.principal);
}

async function stepOf(s: ContentState, predicate: (st: RoadmapStepEdit) => boolean): Promise<{ roadmap: Roadmap; step: RoadmapStepEdit; index: number } | null> {
  for (const r of await s.roadmaps()) {
    const index = r.stepsList.findIndex(predicate);
    const step = r.stepsList[index];
    if (step) return { roadmap: r, step, index };
  }
  return null;
}

function newStep(prefix: string, title: string, index: number): RoadmapStepEdit {
  const id = newId(prefix);
  return {
    id,
    title,
    tone: (["mint", "peach", "lilac", "pink", "sand"] as const)[index % 5] ?? "mint",
    activities: 0,
    bankSize: 0,
    recommended: 0,
    state: "new",
    activeHomework: 0,
    courseId: `course-${id}`,
    bankId: `bank-${id}`,
  };
}

const ImportSchema = z.object({
  name: z.string().max(80).optional(),
  steps: z.array(z.object({ title: z.string().trim().min(2).max(80) })).min(1).max(40),
});

/* ---------- Cours et banques (créés à la première ouverture) ---------- */

async function course(ctx: Ctx, id: string): Promise<Course> {
  const courses = await ctx.s.courses();
  const found = courses.find((c) => c.id === id);
  if (found) return found;
  const ref = (await stepOf(ctx.s, (st) => st.courseId === id)) ?? notFound("Cours");
  const created: Course = {
    id,
    roadmapId: ref.roadmap.id,
    roadmapName: `${ref.roadmap.module === "solfege" ? "Solfège · " : ""}${ref.roadmap.name}`,
    step: ref.index + 1,
    title: ref.step.title,
    activities: defaultActivities(ref.step.title, Math.max(ref.step.activities, 2)),
    savedAt: ref.roadmap.updatedAt,
  };
  courses.push(created);
  return created;
}

async function bank(ctx: Ctx, id: string): Promise<QuestionBank> {
  const banks = await ctx.s.banks();
  const found = banks.find((b) => b.id === id);
  if (found) return found;
  const ref = (await stepOf(ctx.s, (st) => st.bankId === id)) ?? notFound("Banque");
  const created: QuestionBank = {
    id,
    roadmapName: `${ref.roadmap.module === "solfege" ? "Solfège · " : ""}${ref.roadmap.name}`,
    step: ref.index + 1,
    stepTitle: ref.step.title,
    passScore: ref.roadmap.passScore,
    quizLength: ref.roadmap.quizLength,
    minimum: 20,
    questions: defaultQuestions(`${id.slice(-6)}-`, ref.step.bankSize, ref.step.title),
  };
  banks.push(created);
  return created;
}

async function syncBankSize(ctx: Ctx, b: QuestionBank) {
  const ref = await stepOf(ctx.s, (st) => st.bankId === b.id);
  if (ref) {
    ref.step.bankSize = b.questions.length;
    if (ref.step.state === "published") ref.step.state = "modified";
    touch(ctx, ref.roadmap, { kind: "modified", label: `Étape ${String(ref.index + 1)} : banque de questions modifiée` });
  }
}

/* ---------- Catalogue ---------- */

async function adminThemes(s: ContentState): Promise<AdminTheme[]> {
  const [themes, categories, exercises] = await Promise.all([s.themes(), s.categories(), s.exercises()]);
  return [...themes]
    .sort((a, b) => a.order - b.order)
    .map((t) => ({
      id: t.id,
      name: t.name,
      categories: categories
        .filter((c) => c.themeId === t.id)
        .sort((a, b) => a.order - b.order)
        .map((c) => {
          const exerciseIds = exercises.filter((e) => e.categoryId === c.id).map((e) => e.id);
          return {
            id: c.id,
            name: c.name,
            type: c.type,
            levels: c.levelsLabel.replace("Niveaux ", ""),
            exercises: exerciseIds.length,
            workshops: c.workshops,
            free: c.free,
            status: c.status,
            description: c.description.slice(0, 300),
            ages: c.ages,
            order: c.order,
            tone: c.tone,
            teachersUsing: c.teachersUsing,
            assignments: c.assignments,
            exerciseIds,
          };
        }),
    }));
}

async function exerciseOut(s: ContentState, id: string) {
  const [themes, categories, exercises] = await Promise.all([s.themes(), s.categories(), s.exercises()]);
  const e = exercises.find((x) => x.id === id) ?? notFound("Exercice");
  const c = categories.find((x) => x.id === e.categoryId);
  const theme = themes.find((t) => t.id === c?.themeId);
  return {
    id: e.id,
    categoryId: e.categoryId,
    categoryName: c?.name ?? "",
    themeName: theme?.name ?? "",
    title: e.title,
    type: e.type,
    level: e.level,
    levelLabel: e.levelLabel,
    version: e.version,
    draftVersion: e.draftVersion,
    status: e.status,
    params: e.params,
    preview: e.preview,
    versions: e.versions,
    usage: [
      ...e.usage.map((label) => ({ label: `Classe ${label}`, count: 1 })),
      { label: "Affectations de la catégorie", count: c?.assignments ?? 0 },
      { label: "Professeurs qui l'utilisent", count: c?.teachersUsing ?? 0 },
    ],
  };
}

type ContentAdminEndpoints =
  | "admin.roadmaps"
  | "admin.roadmap"
  | "admin.roadmap.create"
  | "admin.roadmap.update"
  | "admin.roadmap.publish"
  | "admin.course"
  | "admin.course.update"
  | "admin.questionBank"
  | "admin.question.save"
  | "admin.question.delete"
  | "admin.courses"
  | "admin.workshops"
  | "admin.themes"
  | "admin.category.save"
  | "admin.exercise"
  | "admin.exercise.save"
  | "admin.collections"
  | "admin.collection.verify"
  | "admin.canon"
  | "admin.canon.save"
  | "admin.instruments"
  | "admin.instrument.update";

/** Ces lectures créent l'élément à la première ouverture : elles passent par une transaction. */
export const MATERIALIZING_GETS = new Set(["admin.course", "admin.questionBank"]);

export const adminHandlers: HandlerMap<typeof endpoints, ContentAdminEndpoints, Ctx> = {
  async "admin.roadmaps"(_input, ctx) {
    return (await ctx.s.roadmaps()).map(toSummary);
  },

  async "admin.roadmap"({ roadmapId }, ctx) {
    return withCount(await roadmap(ctx, roadmapId));
  },

  async "admin.roadmap.create"(input, ctx) {
    const prefix = newId("rm").slice(3, 9);
    let stepsList: RoadmapStepEdit[];
    if (input.source === "duplicate") {
      const source = await roadmap(ctx, input.duplicateOf ?? "");
      stepsList = source.stepsList.map((st, i) => ({ ...newStep(prefix, st.title, i), activities: st.activities, bankSize: st.bankSize }));
    } else if (input.source === "import") {
      let raw: unknown;
      try {
        raw = JSON.parse(input.json ?? "");
      } catch {
        throw new HttpError("validation", "Fichier JSON illisible");
      }
      const parsed = ImportSchema.safeParse(raw);
      if (!parsed.success) throw new HttpError("validation", "Le JSON ne décrit pas une feuille de route (champ « steps » attendu)");
      stepsList = parsed.data.steps.map((st, i) => newStep(prefix, st.title, i));
    } else if (input.source === "template") {
      const template = ["Écouter", "Le rythme", "La portée", "Les notes", "Les durées", "Les intervalles", "Les accords", "Mélodies", "Dictée", "Bilan"];
      stepsList = template.map((t, i) => newStep(prefix, t, i));
    } else {
      stepsList = [newStep(prefix, "Première étape", 0)];
    }
    const created: Roadmap = {
      id: `rm-${prefix}`,
      module: input.module,
      name: input.name,
      subtitle: "Nouvelle feuille de route",
      steps: stepsList.length,
      version: null,
      draftVersion: 1,
      status: "draft",
      activeStudents: null,
      passScore: 7,
      quizLength: 10,
      guestAccess: false,
      updatedBy: shortName(ctx.principal),
      updatedAt: ctx.now,
      stepsList,
      changes: [{ kind: "new", label: "Création de la feuille de route" }],
      teachersUsing: 0,
      publishedAt: null,
    };
    (await ctx.s.roadmaps()).push(created);
    await journal(ctx, "Feuille de route créée", input.name);
    return toSummary(created);
  },

  async "admin.roadmap.update"(input, ctx) {
    const r = await roadmap(ctx, input.roadmapId);
    if (input.passScore !== undefined && input.passScore !== r.passScore) {
      if (input.passScore > r.quizLength) throw new HttpError("validation", "Le seuil dépasse le nombre de questions");
      r.passScore = input.passScore;
      touch(ctx, r, { kind: "modified", label: `Règle de passage : ${String(input.passScore)}/${String(r.quizLength)}` });
    }
    if (input.quizLength !== undefined && input.quizLength !== r.quizLength) {
      if (input.quizLength < r.passScore) throw new HttpError("validation", "Moins de questions que le seuil de passage");
      r.quizLength = input.quizLength;
      touch(ctx, r, { kind: "modified", label: `Questions par essai : ${String(input.quizLength)}` });
    }
    if (input.guestAccess !== undefined && input.guestAccess !== r.guestAccess) {
      r.guestAccess = input.guestAccess;
      touch(ctx, r, { kind: "modified", label: input.guestAccess ? "Ouverte aux élèves sans compte" : "Réservée aux élèves inscrits" });
    }
    if (input.order) {
      const current = r.stepsList.map((st) => st.id);
      if (input.order.length !== current.length || input.order.some((id) => !current.includes(id))) {
        throw new HttpError("validation", "Ordre des étapes invalide");
      }
      r.stepsList = input.order.map((id) => r.stepsList.find((st) => st.id === id) as RoadmapStepEdit);
      touch(ctx, r, { kind: "modified", label: "Ordre des étapes modifié" });
    }
    if (input.step) {
      const patch = input.step;
      const step = r.stepsList.find((st) => st.id === patch.id) ?? notFound("Étape");
      if (patch.title !== undefined) step.title = patch.title;
      if (patch.tone !== undefined) step.tone = patch.tone;
      if (step.state === "published") step.state = "modified";
      touch(ctx, r, { kind: "modified", label: `Étape « ${step.title} » modifiée` });
    }
    if (input.addStep) {
      const step = newStep(r.id.slice(3, 12), input.addStep, r.stepsList.length);
      r.stepsList.push(step);
      touch(ctx, r, { kind: "new", label: `Étape « ${step.title} » ajoutée` });
    }
    if (input.removeStep) {
      const step = r.stepsList.find((st) => st.id === input.removeStep) ?? notFound("Étape");
      if (step.activeHomework > 0) {
        const n = step.activeHomework;
        throw new HttpError("conflict", `Suppression impossible : ${String(n)} devoir${n > 1 ? "s" : ""} actif${n > 1 ? "s" : ""} utilisent cette étape`);
      }
      r.stepsList = r.stepsList.filter((st) => st.id !== step.id);
      touch(ctx, r, { kind: "removed", label: `Étape « ${step.title} » supprimée` });
    }
    await journal(ctx, `Brouillon v${String(r.draftVersion ?? 1)}`, r.name);
    return withCount(r);
  },

  async "admin.roadmap.publish"(input, ctx) {
    const r = await roadmap(ctx, input.roadmapId);
    if (r.draftVersion === null) throw new HttpError("conflict", "Aucun brouillon à publier");
    if (r.status === "archived") throw new HttpError("conflict", "Feuille de route archivée");
    const short = r.stepsList.find((st) => st.bankSize < 20);
    if (short) throw new HttpError("validation", `Étape « ${short.title} » : la banque doit compter au moins 20 questions`);
    if (input.scheduleAt !== null && input.scheduleAt > ctx.now) {
      await journal(ctx, `Publication programmée v${String(r.draftVersion)}`, r.name);
      return withCount(r);
    }
    r.version = r.draftVersion;
    r.draftVersion = null;
    r.status = "published";
    r.changes = [];
    r.publishedAt = ctx.now;
    r.stepsList.forEach((st) => (st.state = "published"));
    r.updatedAt = ctx.now;
    r.updatedBy = shortName(ctx.principal);
    await journal(ctx, `Publié v${String(r.version)}`, `${r.name}${input.note ? ` · ${input.note}` : ""}`);
    return withCount(r);
  },

  async "admin.course"({ courseId }, ctx) {
    return course(ctx, courseId);
  },

  async "admin.course.update"({ courseId, activities }, ctx) {
    const c = await course(ctx, courseId);
    if (new Set(activities.map((a) => a.id)).size !== activities.length) throw new HttpError("validation", "Activités en double");
    c.activities = activities;
    c.savedAt = ctx.now;
    const ref = await stepOf(ctx.s, (st) => st.courseId === courseId);
    if (ref) {
      ref.step.activities = activities.length;
      if (ref.step.state === "published") ref.step.state = "modified";
      if (!ref.roadmap.changes.some((ch) => ch.label.startsWith(`Étape ${String(ref.index + 1)} « ${ref.step.title} » : cours`))) {
        touch(ctx, ref.roadmap, { kind: "modified", label: `Étape ${String(ref.index + 1)} « ${ref.step.title} » : cours modifié` });
      }
    }
    await journal(ctx, "Cours modifié", `${c.roadmapName}, étape ${String(c.step)}`);
    return c;
  },

  async "admin.questionBank"({ bankId }, ctx) {
    return bank(ctx, bankId);
  },

  async "admin.question.save"({ bankId, question }, ctx) {
    const b = await bank(ctx, bankId);
    if (question.correct >= Math.max(question.choices.length, 1) && question.type !== "clapback") {
      throw new HttpError("validation", "La bonne réponse doit faire partie des choix");
    }
    if (question.id) {
      const index = b.questions.findIndex((x) => x.id === question.id);
      const existing = b.questions[index] ?? notFound("Question");
      b.questions[index] = { ...existing, ...question, id: existing.id };
    } else {
      b.questions.push({ ...question, id: newId("q"), successRate: null, status: "draft", insight: null });
    }
    await syncBankSize(ctx, b);
    await journal(ctx, question.id ? "Question modifiée" : "Question ajoutée", `${b.roadmapName}, étape ${String(b.step)}`);
    return b;
  },

  async "admin.question.delete"({ bankId, questionId }, ctx) {
    const b = await bank(ctx, bankId);
    if (!b.questions.some((x) => x.id === questionId)) notFound("Question");
    if (b.questions.length <= b.minimum) {
      throw new HttpError("conflict", `La banque doit garder au moins ${String(b.minimum)} questions`);
    }
    b.questions = b.questions.filter((x) => x.id !== questionId);
    await syncBankSize(ctx, b);
    await journal(ctx, "Question supprimée", `${b.roadmapName}, étape ${String(b.step)}`);
    return b;
  },

  async "admin.courses"(_input, ctx) {
    return (await ctx.s.roadmaps())
      .filter((r) => r.status !== "archived")
      .flatMap((r) =>
        r.stepsList.map((st, i) => ({ id: st.courseId, roadmapId: r.id, roadmapName: r.name, step: i + 1, title: st.title, activities: st.activities, state: st.state })),
      );
  },

  async "admin.workshops"(_input, ctx) {
    const [themes, categories] = await Promise.all([ctx.s.themes(), ctx.s.categories()]);
    return categories.map((c, i) => ({
      id: c.id,
      theme: themes.find((t) => t.id === c.themeId)?.name ?? "",
      name: c.name,
      plays: 400 + ((i * 937) % 5200),
      visible: c.workshops,
      free: c.free,
    }));
  },

  async "admin.themes"(_input, ctx) {
    return adminThemes(ctx.s);
  },

  async "admin.category.save"(input, ctx) {
    const [themes, categories] = await Promise.all([ctx.s.themes(), ctx.s.categories()]);
    if (!themes.some((t) => t.id === input.themeId)) notFound("Thème");
    if (input.ages[0] > input.ages[1]) throw new HttpError("validation", "Tranche d'âge invalide");
    if (input.id) {
      const c = categories.find((x) => x.id === input.id) ?? notFound("Catégorie");
      Object.assign(c, {
        themeId: input.themeId,
        name: input.name,
        description: input.description,
        summary: input.description.slice(0, 140),
        ages: input.ages,
        order: input.order,
        tone: input.tone,
        workshops: input.workshops,
        free: input.free,
      });
      await journal(ctx, "Catégorie modifiée", input.name);
    } else {
      categories.push({
        id: newId("cat"),
        themeId: input.themeId,
        name: input.name,
        summary: input.description.slice(0, 140),
        description: input.description,
        tone: input.tone,
        levelsLabel: "Niveaux 1-1",
        ages: input.ages,
        answerType: "Interactif",
        minutes: 5,
        instruments: ["Tous"],
        keyboard: "—",
        version: 1,
        status: "draft",
        type: "custom",
        workshops: input.workshops,
        free: input.free,
        order: input.order,
        teachersUsing: 0,
        assignments: 0,
      });
      await journal(ctx, "Catégorie créée", input.name);
    }
    if (input.themeOrder) {
      const order = input.themeOrder;
      const ids = themes.map((t) => t.id);
      if (order.length !== ids.length || order.some((id) => !ids.includes(id))) {
        throw new HttpError("validation", "Ordre des thèmes invalide");
      }
      order.forEach((id, i) => {
        const t = themes.find((x) => x.id === id);
        if (t) t.order = i + 1;
      });
    }
    return adminThemes(ctx.s);
  },

  async "admin.exercise"({ exerciseId }, ctx) {
    return exerciseOut(ctx.s, exerciseId);
  },

  async "admin.exercise.save"(input, ctx) {
    const e = (await ctx.s.exercises()).find((x) => x.id === input.exerciseId) ?? notFound("Exercice");
    if (e.params && e.params.mode !== input.params.mode) throw new HttpError("validation", "Le type d'exercice ne peut pas changer");
    if (input.params.mode === "parametric") {
      const order = "CDEFGAB";
      const rank = (n: string) => Number(n.charAt(1)) * 7 + order.indexOf(n.charAt(0));
      if (rank(input.params.low) >= rank(input.params.high)) throw new HttpError("validation", "La note la plus grave doit précéder la plus aiguë");
      e.preview = { kind: "naming", levelId: input.params.clef === "bass" ? `bass-${String(Math.min(e.level, 3))}` : `treble-${String(Math.min(e.level, 4))}`, count: Math.min(input.params.notesPerStaff, 8) };
      e.questions = input.params.questions;
    }
    e.title = input.title;
    e.params = input.params;
    const next = (e.version ?? 0) + 1;
    if (input.publish) {
      e.version = next;
      e.draftVersion = null;
      e.status = "published";
      e.versions.unshift({ version: next, at: ctx.now, by: `${ctx.principal.firstName} ${ctx.principal.lastName}`, note: "Publication" });
      await journal(ctx, `Publié v${String(next)}`, e.title);
    } else {
      e.draftVersion = next;
      await journal(ctx, `Brouillon v${String(next)}`, e.title);
    }
    return exerciseOut(ctx.s, e.id);
  },

  async "admin.collections"(_input, ctx) {
    return ctx.s.collections();
  },

  async "admin.collection.verify"({ collectionId, entryId, action }, ctx) {
    const collections = await ctx.s.collections();
    const col = collections.find((c) => c.id === collectionId) ?? notFound("Recueil");
    const entry = col.entries.find((e) => e.id === entryId) ?? notFound("Ligne");
    if (action === "verify") {
      if (entry.verification !== "pending") throw new HttpError("conflict", "Cette ligne n'attend pas de vérification");
      if (entry.enteredBy === shortName(ctx.principal)) {
        throw new HttpError("forbidden", "Double vérification : un autre administrateur que l'auteur de la saisie doit valider");
      }
      entry.verification = "verified";
      entry.verifiedBy = shortName(ctx.principal);
      col.pending = Math.max(0, col.pending - 1);
      col.verified += 1;
      await journal(ctx, "Vérifié", `${col.name}, ${entry.reference}`);
    } else {
      if (entry.verification !== "verified") throw new HttpError("conflict", "Seule une ligne vérifiée peut être publiée");
      if (entry.published) throw new HttpError("conflict", "Déjà publiée");
      entry.published = true;
      col.published += 1;
      await journal(ctx, "Publié", `${col.name}, ${entry.reference}`);
    }
    return collections;
  },

  async "admin.canon"({ canonId }, ctx) {
    return (await ctx.s.canons()).find((c) => c.id === canonId) ?? notFound("Canon");
  },

  async "admin.canon.save"(input, ctx) {
    const canon = (await ctx.s.canons()).find((c) => c.id === input.canonId) ?? notFound("Canon");
    if (input.verify) {
      if (canon.enteredById === ctx.principal.id) {
        throw new HttpError("forbidden", "Double vérification : vous avez saisi ce canon, un autre administrateur doit le valider");
      }
      canon.verification = "verified";
      canon.reviewer = `${ctx.principal.firstName} ${ctx.principal.lastName}`;
      const entry = (await ctx.s.collections()).flatMap((c) => c.entries).find((e) => e.id === canon.id);
      if (entry) {
        entry.verification = "verified";
        entry.verifiedBy = shortName(ctx.principal);
      }
      await journal(ctx, "Vérifié", canon.title);
      return canon;
    }
    if (canon.verification === "verified") canon.verification = "pending";
    const meter = input.meter ?? canon.meter;
    const beats = Number(meter.split("/")[0]);
    const measures = input.measures ?? canon.measures;
    const wrong = measures.findIndex((m) => m.reduce((sum, f) => sum + FIGURE_BEATS[f], 0) !== beats);
    if (input.measures && wrong >= 0) throw new HttpError("validation", `Mesure ${String(wrong + 1)} : ${String(beats)} temps attendus`);
    Object.assign(canon, {
      ...(input.tempo !== undefined ? { tempo: input.tempo } : {}),
      ...(input.meter !== undefined ? { meter: input.meter } : {}),
      ...(input.key !== undefined ? { key: input.key } : {}),
      ...(input.metronome !== undefined ? { metronome: input.metronome } : {}),
      ...(input.measures !== undefined ? { measures: input.measures } : {}),
      ...(input.fermatas !== undefined ? { fermatas: input.fermatas.filter((f) => f >= 1 && f <= measures.length) } : {}),
      ...(input.studentVoice !== undefined ? { studentVoice: input.studentVoice } : {}),
      ...(input.timbre !== undefined ? { timbre: input.timbre } : {}),
      ...(input.repeats !== undefined ? { repeats: input.repeats } : {}),
    });
    if (input.studentVoice !== undefined) {
      const voice = input.studentVoice;
      if (voice < 1 || voice > canon.voices.length) throw new HttpError("validation", "Voix inconnue");
      canon.playedVoices = canon.voices.map((_, i) => i + 1).filter((v) => v !== voice).slice(0, 1);
    }
    if (input.requestReviewFrom) {
      canon.verification = "requested";
      canon.reviewer = input.requestReviewFrom;
      await journal(ctx, "Vérification demandée", `${canon.title} · ${input.requestReviewFrom}`);
    } else {
      await journal(ctx, "Saisie", `${canon.title} (à vérifier)`);
    }
    return canon;
  },

  async "admin.instruments"(_input, ctx) {
    return ctx.s.instruments();
  },

  async "admin.instrument.update"(input, ctx) {
    const i = (await ctx.s.instruments()).find((x) => x.id === input.instrumentId) ?? notFound("Instrument");
    if (input.transposedDisplay !== undefined) i.transposedDisplay = input.transposedDisplay;
    if (input.offline) {
      const offline = input.offline;
      const b = i.banks.find((x) => x.register === offline.register) ?? notFound("Registre");
      if (offline.value && b.status !== "published") throw new HttpError("conflict", "Registre en cours de normalisation");
      b.offline = offline.value;
    }
    if (input.upload) {
      const upload = input.upload;
      if (i.banks.some((b) => b.register === upload.register)) throw new HttpError("conflict", "Ce registre existe déjà");
      i.banks.push({ register: upload.register, range: upload.range, dynamics: "mf", sizeMb: upload.sizeMb, offline: false, status: "processing" });
    }
    await journal(ctx, "Banque de sons", `${i.name}${input.upload ? `, registre ${input.upload.register}` : ""}`);
    return i;
  },
};
