import { z } from "../../../../config/zod";
import { ApiError } from "../../ApiClient";
import {
  FIGURE_BEATS,
  type AdminTheme,
  type Collection,
  type Course,
  type Instrument,
  type QuestionBank,
  type Roadmap,
  type RoadmapStepEdit,
  type RoadmapSummary,
  type TeacherAccount,
} from "../../contracts/admin";
import type { EndpointName } from "../../endpoints";
import { defaultActivities, defaultQuestions } from "../seed/admin";
import { journal, newId, notFound, shortName, type Ctx, type Handlers } from "./context";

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

function roadmap(ctx: Ctx, id: string): Roadmap {
  return ctx.state.roadmaps.find((r) => r.id === id) ?? notFound("Feuille de route");
}

/** Toute modification d'une version publiée ouvre (ou complète) un brouillon. */
function touch(ctx: Ctx, r: Roadmap, change: Roadmap["changes"][number]) {
  if (r.status === "archived") throw new ApiError("conflict", "Feuille de route archivée : dupliquez-la pour la modifier");
  r.draftVersion ??= (r.version ?? 0) + 1;
  r.changes.push(change);
  r.updatedAt = ctx.now;
  r.updatedBy = shortName(ctx.user);
}

function stepOf(ctx: Ctx, predicate: (s: RoadmapStepEdit) => boolean): { roadmap: Roadmap; step: RoadmapStepEdit; index: number } | null {
  for (const r of ctx.state.roadmaps) {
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

/* ---------- Cours et banques ---------- */

function course(ctx: Ctx, id: string): Course {
  const found = ctx.state.courses.find((c) => c.id === id);
  if (found) return found;
  const ref = stepOf(ctx, (s) => s.courseId === id) ?? notFound("Cours");
  const created: Course = {
    id,
    roadmapId: ref.roadmap.id,
    roadmapName: `${ref.roadmap.module === "solfege" ? "Solfège · " : ""}${ref.roadmap.name}`,
    step: ref.index + 1,
    title: ref.step.title,
    activities: defaultActivities(ref.step.title, Math.max(ref.step.activities, 2)),
    savedAt: ref.roadmap.updatedAt,
  };
  ctx.state.courses.push(created);
  return created;
}

function bank(ctx: Ctx, id: string): QuestionBank {
  const found = ctx.state.banks.find((b) => b.id === id);
  if (found) return found;
  const ref = stepOf(ctx, (s) => s.bankId === id) ?? notFound("Banque");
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
  ctx.state.banks.push(created);
  return created;
}

function syncBankSize(ctx: Ctx, b: QuestionBank) {
  const ref = stepOf(ctx, (s) => s.bankId === b.id);
  if (ref) {
    ref.step.bankSize = b.questions.length;
    if (ref.step.state === "published") ref.step.state = "modified";
    touch(ctx, ref.roadmap, { kind: "modified", label: `Étape ${String(ref.index + 1)} : banque de questions modifiée` });
  }
}

/* ---------- Catalogue ---------- */

function adminThemes(ctx: Ctx): AdminTheme[] {
  return [...ctx.state.themes]
    .sort((a, b) => a.order - b.order)
    .map((t) => ({
      id: t.id,
      name: t.name,
      categories: ctx.state.categories
        .filter((c) => c.themeId === t.id)
        .sort((a, b) => a.order - b.order)
        .map((c) => {
          const exerciseIds = ctx.state.exercises.filter((e) => e.categoryId === c.id).map((e) => e.id);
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

function exerciseOut(ctx: Ctx, id: string) {
  const e = ctx.state.exercises.find((x) => x.id === id) ?? notFound("Exercice");
  const c = ctx.state.categories.find((x) => x.id === e.categoryId);
  const theme = ctx.state.themes.find((t) => t.id === c?.themeId);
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

/* ---------- Comptes ---------- */

async function teacherOut(ctx: Ctx, t: TeacherAccount): Promise<TeacherAccount> {
  const account = await ctx.findAccount(t.id);
  if (!account) return t;
  const classes = ctx.state.classes.filter((c) => c.teacherId === t.id);
  return {
    ...t,
    classes: classes.length,
    students: new Set(classes.flatMap((c) => c.studentIds)).size,
    twoFactor: account.user.twoFactorEnabled,
  };
}

function instrument(ctx: Ctx, id: string): Instrument {
  return ctx.state.instruments.find((i) => i.id === id) ?? notFound("Instrument");
}

function collections(ctx: Ctx): Collection[] {
  return ctx.state.collections;
}

type AdminEndpoints = Extract<EndpointName, `admin.${string}`>;

export const adminHandlers: Handlers<AdminEndpoints> = {
  "admin.roadmaps"(_input, ctx) {
    return ctx.state.roadmaps.map(toSummary);
  },

  "admin.roadmap"({ roadmapId }, ctx) {
    return withCount(roadmap(ctx, roadmapId));
  },

  "admin.roadmap.create"(input, ctx) {
    const prefix = newId("rm").slice(3, 9);
    let stepsList: RoadmapStepEdit[];
    if (input.source === "duplicate") {
      const source = roadmap(ctx, input.duplicateOf ?? "");
      stepsList = source.stepsList.map((s, i) => ({ ...newStep(prefix, s.title, i), activities: s.activities, bankSize: s.bankSize }));
    } else if (input.source === "import") {
      let raw: unknown;
      try {
        raw = JSON.parse(input.json ?? "");
      } catch {
        throw new ApiError("validation", "Fichier JSON illisible");
      }
      const parsed = ImportSchema.safeParse(raw);
      if (!parsed.success) throw new ApiError("validation", "Le JSON ne décrit pas une feuille de route (champ « steps » attendu)");
      stepsList = parsed.data.steps.map((s, i) => newStep(prefix, s.title, i));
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
      updatedBy: shortName(ctx.user),
      updatedAt: ctx.now,
      stepsList,
      changes: [{ kind: "new", label: "Création de la feuille de route" }],
      teachersUsing: 0,
      publishedAt: null,
    };
    ctx.state.roadmaps.push(created);
    journal(ctx, "Feuille de route créée", input.name);
    return toSummary(created);
  },

  "admin.roadmap.update"(input, ctx) {
    const r = roadmap(ctx, input.roadmapId);
    if (input.passScore !== undefined && input.passScore !== r.passScore) {
      if (input.passScore > r.quizLength) throw new ApiError("validation", "Le seuil dépasse le nombre de questions");
      r.passScore = input.passScore;
      touch(ctx, r, { kind: "modified", label: `Règle de passage : ${String(input.passScore)}/${String(r.quizLength)}` });
    }
    if (input.quizLength !== undefined && input.quizLength !== r.quizLength) {
      if (input.quizLength < r.passScore) throw new ApiError("validation", "Moins de questions que le seuil de passage");
      r.quizLength = input.quizLength;
      touch(ctx, r, { kind: "modified", label: `Questions par essai : ${String(input.quizLength)}` });
    }
    if (input.guestAccess !== undefined && input.guestAccess !== r.guestAccess) {
      r.guestAccess = input.guestAccess;
      touch(ctx, r, { kind: "modified", label: input.guestAccess ? "Ouverte aux élèves sans compte" : "Réservée aux élèves inscrits" });
    }
    if (input.order) {
      const current = r.stepsList.map((s) => s.id);
      if (input.order.length !== current.length || input.order.some((id) => !current.includes(id))) {
        throw new ApiError("validation", "Ordre des étapes invalide");
      }
      r.stepsList = input.order.map((id) => r.stepsList.find((s) => s.id === id) as RoadmapStepEdit);
      touch(ctx, r, { kind: "modified", label: "Ordre des étapes modifié" });
    }
    if (input.step) {
      const step = r.stepsList.find((s) => s.id === input.step?.id) ?? notFound("Étape");
      if (input.step.title !== undefined) step.title = input.step.title;
      if (input.step.tone !== undefined) step.tone = input.step.tone;
      if (step.state === "published") step.state = "modified";
      touch(ctx, r, { kind: "modified", label: `Étape « ${step.title} » modifiée` });
    }
    if (input.addStep) {
      const step = newStep(r.id.slice(3, 12), input.addStep, r.stepsList.length);
      r.stepsList.push(step);
      touch(ctx, r, { kind: "new", label: `Étape « ${step.title} » ajoutée` });
    }
    if (input.removeStep) {
      const step = r.stepsList.find((s) => s.id === input.removeStep) ?? notFound("Étape");
      if (step.activeHomework > 0) {
        throw new ApiError("conflict", `Suppression impossible : ${String(step.activeHomework)} devoir${step.activeHomework > 1 ? "s" : ""} actif${step.activeHomework > 1 ? "s" : ""} utilisent cette étape`);
      }
      r.stepsList = r.stepsList.filter((s) => s.id !== step.id);
      touch(ctx, r, { kind: "removed", label: `Étape « ${step.title} » supprimée` });
    }
    journal(ctx, `Brouillon v${String(r.draftVersion ?? 1)}`, r.name);
    return withCount(r);
  },

  "admin.roadmap.publish"(input, ctx) {
    const r = roadmap(ctx, input.roadmapId);
    if (r.draftVersion === null) throw new ApiError("conflict", "Aucun brouillon à publier");
    if (r.status === "archived") throw new ApiError("conflict", "Feuille de route archivée");
    const short = r.stepsList.find((s) => s.bankSize < 20);
    if (short) throw new ApiError("validation", `Étape « ${short.title} » : la banque doit compter au moins 20 questions`);
    if (input.scheduleAt !== null && input.scheduleAt > ctx.now) {
      journal(ctx, `Publication programmée v${String(r.draftVersion)}`, r.name);
      return withCount(r);
    }
    r.version = r.draftVersion;
    r.draftVersion = null;
    r.status = "published";
    r.changes = [];
    r.publishedAt = ctx.now;
    r.stepsList.forEach((s) => (s.state = "published"));
    r.updatedAt = ctx.now;
    r.updatedBy = shortName(ctx.user);
    journal(ctx, `Publié v${String(r.version)}`, `${r.name}${input.note ? ` · ${input.note}` : ""}`);
    return withCount(r);
  },

  "admin.course"({ courseId }, ctx) {
    return course(ctx, courseId);
  },

  "admin.course.update"({ courseId, activities }, ctx) {
    const c = course(ctx, courseId);
    if (new Set(activities.map((a) => a.id)).size !== activities.length) throw new ApiError("validation", "Activités en double");
    c.activities = activities;
    c.savedAt = ctx.now;
    const ref = stepOf(ctx, (s) => s.courseId === courseId);
    if (ref) {
      ref.step.activities = activities.length;
      if (ref.step.state === "published") ref.step.state = "modified";
      if (!ref.roadmap.changes.some((ch) => ch.label.startsWith(`Étape ${String(ref.index + 1)} « ${ref.step.title} » : cours`))) {
        touch(ctx, ref.roadmap, { kind: "modified", label: `Étape ${String(ref.index + 1)} « ${ref.step.title} » : cours modifié` });
      }
    }
    journal(ctx, "Cours modifié", `${c.roadmapName}, étape ${String(c.step)}`);
    return c;
  },

  "admin.questionBank"({ bankId }, ctx) {
    return bank(ctx, bankId);
  },

  "admin.question.save"({ bankId, question }, ctx) {
    const b = bank(ctx, bankId);
    if (question.correct >= Math.max(question.choices.length, 1) && question.type !== "clapback") {
      throw new ApiError("validation", "La bonne réponse doit faire partie des choix");
    }
    if (question.id) {
      const index = b.questions.findIndex((x) => x.id === question.id);
      const existing = b.questions[index] ?? notFound("Question");
      b.questions[index] = { ...existing, ...question, id: existing.id };
    } else {
      b.questions.push({ ...question, id: newId("q"), successRate: null, status: "draft", insight: null });
    }
    syncBankSize(ctx, b);
    journal(ctx, question.id ? "Question modifiée" : "Question ajoutée", `${b.roadmapName}, étape ${String(b.step)}`);
    return b;
  },

  "admin.question.delete"({ bankId, questionId }, ctx) {
    const b = bank(ctx, bankId);
    if (!b.questions.some((x) => x.id === questionId)) notFound("Question");
    if (b.questions.length <= b.minimum) {
      throw new ApiError("conflict", `La banque doit garder au moins ${String(b.minimum)} questions`);
    }
    b.questions = b.questions.filter((x) => x.id !== questionId);
    syncBankSize(ctx, b);
    journal(ctx, "Question supprimée", `${b.roadmapName}, étape ${String(b.step)}`);
    return b;
  },

  "admin.courses"(_input, ctx) {
    return ctx.state.roadmaps
      .filter((r) => r.status !== "archived")
      .flatMap((r) =>
        r.stepsList.map((s, i) => ({
          id: s.courseId,
          roadmapId: r.id,
          roadmapName: r.name,
          step: i + 1,
          title: s.title,
          activities: s.activities,
          state: s.state,
        })),
      );
  },

  "admin.workshops"(_input, ctx) {
    return ctx.state.categories.map((c, i) => ({
      id: c.id,
      theme: ctx.state.themes.find((t) => t.id === c.themeId)?.name ?? "",
      name: c.name,
      plays: 400 + ((i * 937) % 5200),
      visible: c.workshops,
      free: c.free,
    }));
  },

  "admin.themes"(_input, ctx) {
    return adminThemes(ctx);
  },

  "admin.category.save"(input, ctx) {
    if (!ctx.state.themes.some((t) => t.id === input.themeId)) notFound("Thème");
    if (input.ages[0] > input.ages[1]) throw new ApiError("validation", "Tranche d'âge invalide");
    if (input.id) {
      const c = ctx.state.categories.find((x) => x.id === input.id) ?? notFound("Catégorie");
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
      journal(ctx, "Catégorie modifiée", input.name);
    } else {
      ctx.state.categories.push({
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
      journal(ctx, "Catégorie créée", input.name);
    }
    if (input.themeOrder) {
      const ids = ctx.state.themes.map((t) => t.id);
      if (input.themeOrder.length !== ids.length || input.themeOrder.some((id) => !ids.includes(id))) {
        throw new ApiError("validation", "Ordre des thèmes invalide");
      }
      input.themeOrder.forEach((id, i) => {
        const t = ctx.state.themes.find((x) => x.id === id);
        if (t) t.order = i + 1;
      });
    }
    return adminThemes(ctx);
  },

  "admin.exercise"({ exerciseId }, ctx) {
    return exerciseOut(ctx, exerciseId);
  },

  "admin.exercise.save"(input, ctx) {
    const e = ctx.state.exercises.find((x) => x.id === input.exerciseId) ?? notFound("Exercice");
    if (e.params && e.params.mode !== input.params.mode) throw new ApiError("validation", "Le type d'exercice ne peut pas changer");
    if (input.params.mode === "parametric") {
      const order = "CDEFGAB";
      const rank = (n: string) => Number(n.charAt(1)) * 7 + order.indexOf(n.charAt(0));
      if (rank(input.params.low) >= rank(input.params.high)) throw new ApiError("validation", "La note la plus grave doit précéder la plus aiguë");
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
      e.versions.unshift({ version: next, at: ctx.now, by: `${ctx.user.firstName} ${ctx.user.lastName}`, note: "Publication" });
      journal(ctx, `Publié v${String(next)}`, e.title);
    } else {
      e.draftVersion = next;
      journal(ctx, `Brouillon v${String(next)}`, e.title);
    }
    return exerciseOut(ctx, e.id);
  },

  "admin.collections"(_input, ctx) {
    return collections(ctx);
  },

  "admin.collection.verify"({ collectionId, entryId, action }, ctx) {
    const col = ctx.state.collections.find((c) => c.id === collectionId) ?? notFound("Recueil");
    const entry = col.entries.find((e) => e.id === entryId) ?? notFound("Ligne");
    if (action === "verify") {
      if (entry.verification !== "pending") throw new ApiError("conflict", "Cette ligne n'attend pas de vérification");
      if (entry.enteredBy === shortName(ctx.user)) {
        throw new ApiError("forbidden", "Double vérification : un autre administrateur que l'auteur de la saisie doit valider");
      }
      entry.verification = "verified";
      entry.verifiedBy = shortName(ctx.user);
      col.pending = Math.max(0, col.pending - 1);
      col.verified += 1;
      journal(ctx, "Vérifié", `${col.name}, ${entry.reference}`);
    } else {
      if (entry.verification !== "verified") throw new ApiError("conflict", "Seule une ligne vérifiée peut être publiée");
      if (entry.published) throw new ApiError("conflict", "Déjà publiée");
      entry.published = true;
      col.published += 1;
      journal(ctx, "Publié", `${col.name}, ${entry.reference}`);
    }
    return collections(ctx);
  },

  "admin.canon"({ canonId }, ctx) {
    return ctx.state.canons.find((c) => c.id === canonId) ?? notFound("Canon");
  },

  "admin.canon.save"(input, ctx) {
    const canon = ctx.state.canons.find((c) => c.id === input.canonId) ?? notFound("Canon");
    if (input.verify) {
      if (canon.enteredById === ctx.user.id) {
        throw new ApiError("forbidden", "Double vérification : vous avez saisi ce canon, un autre administrateur doit le valider");
      }
      canon.verification = "verified";
      canon.reviewer = `${ctx.user.firstName} ${ctx.user.lastName}`;
      const entry = ctx.state.collections.flatMap((c) => c.entries).find((e) => e.id === canon.id);
      if (entry) {
        entry.verification = "verified";
        entry.verifiedBy = shortName(ctx.user);
      }
      journal(ctx, "Vérifié", canon.title);
      return canon;
    }
    if (canon.verification === "verified") canon.verification = "pending";
    const meter = input.meter ?? canon.meter;
    const beats = Number(meter.split("/")[0]);
    const measures = input.measures ?? canon.measures;
    const wrong = measures.findIndex((m) => m.reduce((sum, f) => sum + FIGURE_BEATS[f], 0) !== beats);
    if (input.measures && wrong >= 0) throw new ApiError("validation", `Mesure ${String(wrong + 1)} : ${String(beats)} temps attendus`);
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
      if (input.studentVoice < 1 || input.studentVoice > canon.voices.length) throw new ApiError("validation", "Voix inconnue");
      canon.playedVoices = canon.voices.map((_, i) => i + 1).filter((v) => v !== input.studentVoice).slice(0, 1);
    }
    if (input.requestReviewFrom) {
      canon.verification = "requested";
      canon.reviewer = input.requestReviewFrom;
      journal(ctx, "Vérification demandée", `${canon.title} · ${input.requestReviewFrom}`);
    } else {
      journal(ctx, "Saisie", `${canon.title} (à vérifier)`);
    }
    return canon;
  },

  async "admin.teachers"(_input, ctx) {
    return Promise.all(ctx.state.teachers.filter((t) => t.status !== "deleted").map((t) => teacherOut(ctx, t)));
  },

  "admin.teacher.invite"(input, ctx) {
    const email = input.email.toLowerCase();
    if (ctx.state.teachers.some((t) => t.email === email && t.status !== "deleted")) {
      throw new ApiError("conflict", "Un compte existe déjà avec cette adresse");
    }
    const teacher: TeacherAccount = {
      id: newId("u"),
      name: input.name,
      email,
      school: input.school,
      tone: "peach",
      classes: 0,
      students: 0,
      twoFactor: false,
      lastLogin: null,
      status: "invited",
    };
    ctx.state.teachers.push(teacher);
    journal(ctx, "Invitation envoyée", `${input.name} · lien valable 72 h`);
    return teacher;
  },

  async "admin.teacher.update"({ teacherId, action, transferTo }, ctx) {
    const t = ctx.state.teachers.find((x) => x.id === teacherId && x.status !== "deleted") ?? notFound("Enseignant");
    const account = await ctx.findAccount(teacherId);
    switch (action) {
      case "suspend":
        if (t.status === "suspended") throw new ApiError("conflict", "Déjà suspendu");
        t.status = "suspended";
        await ctx.revokeSessionsOf(teacherId);
        journal(ctx, "Enseignant suspendu", t.name);
        break;
      case "reactivate":
        if (t.status !== "suspended") throw new ApiError("conflict", "Ce compte n'est pas suspendu");
        t.status = account ? "active" : "invited";
        journal(ctx, "Enseignant réactivé", t.name);
        break;
      case "resend":
        if (t.status !== "invited") throw new ApiError("conflict", "Ce compte est déjà activé");
        journal(ctx, "Invitation renvoyée", t.name);
        break;
      case "reset2fa":
        if (account) {
          await ctx.saveAccount({ ...account, totpSecret: null, pendingTotpSecret: null, user: { ...account.user, twoFactorEnabled: false } });
          await ctx.revokeSessionsOf(teacherId);
        }
        t.twoFactor = false;
        journal(ctx, "Double authentification réinitialisée", t.name);
        break;
      case "delete": {
        const target = transferTo ? ctx.state.teachers.find((x) => x.id === transferTo && x.status === "active" && x.id !== teacherId) : undefined;
        if (transferTo && !target) throw new ApiError("validation", "Choisissez un enseignant actif pour reprendre les classes");
        const classes = ctx.state.classes.filter((c) => c.teacherId === teacherId);
        for (const c of classes) {
          if (target) c.teacherId = target.id;
          else c.teacherId = "archived";
        }
        t.status = "deleted";
        await ctx.revokeSessionsOf(teacherId);
        journal(ctx, "Enseignant supprimé", `${t.name} · ${String(classes.length)} classe(s) ${target ? `transférée(s) à ${target.name}` : "archivée(s)"}`);
        break;
      }
    }
    return teacherOut(ctx, t);
  },

  "admin.instruments"(_input, ctx) {
    return ctx.state.instruments;
  },

  "admin.instrument.update"(input, ctx) {
    const i = instrument(ctx, input.instrumentId);
    if (input.transposedDisplay !== undefined) i.transposedDisplay = input.transposedDisplay;
    if (input.offline) {
      const b = i.banks.find((x) => x.register === input.offline?.register) ?? notFound("Registre");
      if (input.offline.value && b.status !== "published") throw new ApiError("conflict", "Registre en cours de normalisation");
      b.offline = input.offline.value;
    }
    if (input.upload) {
      if (i.banks.some((b) => b.register === input.upload?.register)) throw new ApiError("conflict", "Ce registre existe déjà");
      i.banks.push({ register: input.upload.register, range: input.upload.range, dynamics: "mf", sizeMb: input.upload.sizeMb, offline: false, status: "processing" });
    }
    journal(ctx, "Banque de sons", `${i.name}${input.upload ? `, registre ${input.upload.register}` : ""}`);
    return i;
  },

  "admin.moderation"(_input, ctx) {
    return [...ctx.state.reports].sort((a, b) => b.at - a.at);
  },

  "admin.moderation.resolve"({ reportId, action }, ctx) {
    const report = ctx.state.reports.find((r) => r.id === reportId) ?? notFound("Signalement");
    if (report.status === "closed") throw new ApiError("conflict", "Signalement déjà traité");
    const labels = { close: "Signalement classé", "warn-teacher": "Professeur averti", "reactions-only": "Salon limité aux réactions", "close-room": "Salon coupé" };
    if (action === "reactions-only") report.roomMode = "reactions";
    if (action === "close-room") report.roomMode = "closed";
    if (action === "reactions-only" && report.context.startsWith("Cycle 1")) {
      const cls = ctx.state.classes.find((c) => c.id === "c-cycle-1-2");
      if (cls) cls.chatMode = "reactions";
    }
    report.status = "closed";
    journal(ctx, labels[action], report.title);
    return [...ctx.state.reports].sort((a, b) => b.at - a.at);
  },

  "admin.stats"(_input, ctx) {
    return ctx.state.stats;
  },

  "admin.journal"({ limit }, ctx) {
    return ctx.state.journal.slice(0, limit ?? 50);
  },
};
