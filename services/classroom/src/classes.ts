import { RoadmapTrackingBaseSchema } from "@musikids/contracts/internal";
import { MAX_CLASS_SIZE, SecretImagesSchema, type ClassSummary, type Student, type Team } from "@musikids/contracts/staff/classes";
import type { ClassColor, Level } from "@musikids/contracts/staff/common";
import type { endpoints } from "@musikids/contracts/staff/endpoints";
import { SKILL_AXES } from "@musikids/contracts/staff/stats";
import type { ClassRow, QuizRow } from "@musikids/demo-data/staff/state";
import { createRng, randomSeed, shuffle } from "@musikids/music-core/music/random";
import type { HandlerMap } from "@musikids/service-kit/endpoints";
import { HttpError, notFound } from "@musikids/service-kit/errors";
import { newId } from "@musikids/service-kit/ids";
import { OkResultSchema } from "@musikids/contracts/internal";
import { classStudent, daysSince, ownClass, teacherDisplayName, type Ctx, type StudentView } from "./context";
import type { HomeworkDoc } from "./state";

export const INACTIVE_DAYS = 7;
const COLORS: ClassColor[] = ["teal", "peach", "lilac", "sand", "pink"];
const ROADMAP_BY_LEVEL: Record<Level, string> = {
  eveil: "rm-eveil",
  initiation: "rm-solfege-init1",
  cycle1: "rm-solfege-c1-1",
  cycle2: "rm-solfege-c1-2",
};

const WEEKDAYS_SHORT = ["Dim.", "Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam."];
const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

/** « Jeu. 17 h » (heure de Paris, comme l'école). */
export function shortSlot(time: number): string {
  const d = parisDate(time);
  const minutes = d.minutes ? String(d.minutes).padStart(2, "0") : "";
  return `${WEEKDAYS_SHORT[d.weekday] ?? ""} ${String(d.hours)} h${minutes ? ` ${minutes}` : ""}`;
}

export function weekdayName(time: number): string {
  return WEEKDAYS[parisDate(time).weekday] ?? "";
}

function parisDate(time: number): { weekday: number; hours: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(time);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday")), hours: Number(get("hour")), minutes: Number(get("minute")) };
}

export function upcomingQuiz(quizzes: QuizRow[], predicate: (q: QuizRow) => boolean): QuizRow | undefined {
  return quizzes
    .filter((q) => predicate(q) && (q.status === "scheduled" || q.status === "open") && q.scheduledAt !== null)
    .sort((a, b) => (a.scheduledAt ?? 0) - (b.scheduledAt ?? 0))[0];
}

export function classSummary(cls: ClassRow, quizzes: QuizRow[], homework: HomeworkDoc[]): ClassSummary {
  const quiz = upcomingQuiz(quizzes, (q) => q.classId === cls.id);
  return {
    id: cls.id,
    name: cls.name,
    color: cls.color,
    illustration: cls.illustration,
    schedule: cls.schedule,
    year: cls.year,
    level: cls.level,
    instrument: cls.instrument,
    studentCount: cls.studentIds.length,
    coTeacher: cls.coTeacher,
    ranking: cls.ranking,
    chatMode: cls.chatMode,
    activeHomework: homework.filter((h) => h.classId === cls.id && h.status === "active").length,
    nextQuiz: quiz?.scheduledAt ? `Quiz ${weekdayName(quiz.scheduledAt)}` : null,
    submissionRate: cls.submissionRate,
    averageScore: cls.averageScore,
    weakTopic: cls.weakTopic,
    roadmapId: cls.roadmapId,
  };
}

async function summaries(ctx: Ctx, classes: ClassRow[]): Promise<ClassSummary[]> {
  const [quizzes, homework] = await Promise.all([ctx.s.quizzesOf(ctx.principal.id), ctx.s.homeworkOf(ctx.principal.id)]);
  return classes.map((c) => classSummary(c, quizzes, homework));
}

async function toStudents(ctx: Ctx, cls: ClassRow, students: StudentView[]): Promise<Student[]> {
  const roadmap = (await ctx.people.roadmaps([cls.roadmapId])).get(cls.roadmapId);
  return students.map((s) => ({
    id: s.id,
    code: s.code,
    firstName: s.firstName,
    age: s.age,
    tone: s.tone,
    instrument: s.instrument,
    level: s.level,
    roadmap: { name: roadmap?.name ?? "—", step: s.step, total: roadmap?.steps ?? 12 },
    lastActivityDays: daysSince(ctx.now, s.lastActivityAt),
    homeworkDone: s.homeworkDone,
    homeworkTotal: s.homeworkTotal,
    device: s.device,
    registeredAt: s.registeredAt,
  }));
}

export function detachFromClass(cls: ClassRow, studentId: string) {
  cls.studentIds = cls.studentIds.filter((id) => id !== studentId);
  for (const team of cls.teams) {
    team.memberIds = team.memberIds.filter((id) => id !== studentId);
    if (team.captainId === studentId) team.captainId = team.memberIds[0] ?? null;
  }
  for (const group of cls.groups) group.memberIds = group.memberIds.filter((id) => id !== studentId);
  cls.groups = cls.groups.filter((g) => g.memberIds.length > 0);
}

function findTeam(cls: ClassRow, teamId: string): Team {
  return cls.teams.find((t) => t.id === teamId) ?? notFound("Équipe");
}

async function notify(ctx: Ctx, studentIds: readonly string[], text: string, detail: string) {
  for (const studentId of studentIds) {
    const list = await ctx.s.notifications(studentId);
    list.push({ id: newId("n"), studentId, text: text.slice(0, 120), detail: detail.slice(0, 120), at: ctx.now });
  }
}

type ClassEndpoints =
  | "teacher.dashboard"
  | "teacher.classes"
  | "teacher.class"
  | "teacher.class.create"
  | "teacher.class.update"
  | "teacher.student.lookup"
  | "teacher.student.add"
  | "teacher.student.remove"
  | "teacher.student.move"
  | "teacher.student.regenerateSecret"
  | "teacher.student.logoutDevices"
  | "teacher.student.remind"
  | "teacher.team.create"
  | "teacher.team.update"
  | "teacher.team.delete"
  | "teacher.teams.shuffle"
  | "teacher.group.create"
  | "teacher.group.delete"
  | "teacher.announcement.create"
  | "teacher.chatLog"
  | "teacher.stats"
  | "teacher.roadmap";

export const classHandlers: HandlerMap<typeof endpoints, ClassEndpoints, Ctx> = {
  async "teacher.dashboard"(_input, ctx) {
    const me = ctx.principal.id;
    const [classes, corrections, homework, quizzes] = await Promise.all([ctx.s.classesOf(me), ctx.s.correctionsOf(me), ctx.s.homeworkOf(me), ctx.s.quizzesOf(me)]);
    const pending = corrections.filter((c) => c.status === "pending");
    const week = ctx.now + 7 * 86_400_000;
    const due = homework.filter((h) => h.status === "active" && h.dueAt > ctx.now && h.dueAt < week).sort((a, b) => a.dueAt - b.dueAt);
    const students = await ctx.people.students(classes.flatMap((c) => c.studentIds));
    const inactive = classes
      .flatMap((cls) => cls.studentIds.map((id) => ({ s: students.get(id), cls })))
      .filter((e): e is { s: StudentView; cls: ClassRow } => e.s !== undefined)
      .map(({ s, cls }) => ({ studentId: s.id, firstName: s.firstName, tone: s.tone, className: cls.name, days: daysSince(ctx.now, s.lastActivityAt) }))
      .filter((s) => s.days >= INACTIVE_DAYS)
      .sort((a, b) => b.days - a.days);
    const quiz = upcomingQuiz(quizzes, () => true);
    const first = classes[0];
    const sorted = [...(first?.topics ?? [])].sort((a, b) => b.score - a.score);
    const topics = sorted.length > 4 ? [...sorted.slice(0, 2), ...sorted.slice(-2)] : sorted;
    return {
      today: ctx.now,
      kpis: {
        pendingCorrections: pending.length,
        audioCorrections: pending.filter((c) => c.kind === "audio").length,
        dueThisWeek: due.length,
        nextDueLabel: due[0] ? weekdayName(due[0].dueAt) : null,
        inactiveCount: inactive.length,
        inactiveNames: inactive.map((s) => s.firstName),
        nextQuiz: quiz?.scheduledAt ? { label: shortSlot(quiz.scheduledAt), title: quiz.title, className: quiz.className, quizId: quiz.id } : null,
      },
      classes: classes.map((c) => classSummary(c, quizzes, homework)),
      todo: pending.slice(0, 3).map((c) => ({ correctionId: c.id, firstName: c.firstName, tone: c.tone, label: `${c.homeworkTitle} · ${c.kind === "audio" ? "audio" : "photo"}` })),
      topics: { className: first?.name ?? "", items: topics },
      inactive,
    };
  },

  async "teacher.classes"(_input, ctx) {
    return summaries(ctx, await ctx.s.classesOf(ctx.principal.id));
  },

  async "teacher.class"({ classId }, ctx) {
    const cls = await ownClass(ctx, classId);
    const [summary] = await summaries(ctx, [cls]);
    return {
      ...(summary as ClassSummary),
      students: await toStudents(ctx, cls, await ctx.people.ofClass(cls)),
      teams: cls.teams,
      groups: cls.groups,
      announcements: cls.announcements,
    };
  },

  async "teacher.class.create"(input, ctx) {
    const classes = await ctx.s.classesOf(ctx.principal.id);
    if (classes.some((c) => c.name.toLowerCase() === input.name.toLowerCase() && c.year === input.year)) {
      throw new HttpError("conflict", "Vous avez déjà une classe de ce nom cette année");
    }
    const co = input.coTeacherEmail ? await ctx.people.staffByEmail(input.coTeacherEmail.toLowerCase()) : undefined;
    const cls: ClassRow = {
      id: newId("c"),
      teacherId: ctx.principal.id,
      name: input.name,
      color: input.color,
      illustration: input.illustration,
      schedule: input.schedule,
      year: input.year,
      level: input.level,
      instrument: input.instrument,
      coTeacher: co && co.role === "teacher" && co.status !== "deleted" ? co.name : input.coTeacherEmail || null,
      ranking: input.level !== "eveil",
      chatMode: "reactions",
      roadmapId: ROADMAP_BY_LEVEL[input.level],
      studentIds: [],
      teams: [],
      groups: [],
      announcements: [],
      submissionRate: 0,
      averageScore: 0,
      weakTopic: null,
      topics: [],
    };
    classes.push(cls);
    const [summary] = await summaries(ctx, [cls]);
    return summary as ClassSummary;
  },

  async "teacher.class.update"(input, ctx) {
    const cls = await ownClass(ctx, input.classId);
    if (input.ranking !== undefined) cls.ranking = input.ranking;
    if (input.chatMode !== undefined) cls.chatMode = input.chatMode;
    if (input.name !== undefined) cls.name = input.name;
    if (input.schedule !== undefined) cls.schedule = input.schedule;
    const [summary] = await summaries(ctx, [cls]);
    return summary as ClassSummary;
  },

  async "teacher.student.lookup"({ classId, code }, ctx) {
    const cls = await ownClass(ctx, classId);
    const key = `lookup:${ctx.principal.id}`;
    const check = await ctx.deps.lookupLimiter.check(key);
    if (!check.allowed) throw new HttpError("rate_limited", "Trop de recherches", { retryAfterMs: check.retryAfterMs });
    const found = await ctx.people.byCode(code);
    if (!found) {
      await ctx.deps.lookupLimiter.fail(key);
      throw new HttpError("not_found", "Aucun élève ne correspond à ce code");
    }
    const others = await ctx.s.classesOfStudent(found.id);
    return {
      firstName: found.firstName,
      age: found.age,
      tone: found.tone,
      instrument: found.instrument,
      level: found.level,
      registeredAt: found.registeredAt,
      parentValidated: found.parentValidated,
      alreadyInClass: cls.studentIds.includes(found.id),
      otherClasses: others.filter((c) => c.id !== cls.id).length,
    };
  },

  async "teacher.student.add"({ classId, code }, ctx) {
    const cls = await ownClass(ctx, classId);
    const found = await ctx.people.byCode(code);
    if (!found) throw new HttpError("not_found", "Aucun élève ne correspond à ce code");
    if (!found.parentValidated) throw new HttpError("conflict", "Le compte attend la validation d'un parent");
    if (cls.studentIds.includes(found.id)) throw new HttpError("conflict", "Cet élève est déjà dans la classe");
    if (cls.studentIds.length >= MAX_CLASS_SIZE) throw new HttpError("conflict", `Une classe compte au plus ${String(MAX_CLASS_SIZE)} élèves`);
    cls.studentIds.push(found.id);
    const teacher = await teacherDisplayName(ctx, ctx.principal.id);
    await notify(ctx, [found.id], `${teacher} t'a ajouté·e à sa classe`, cls.name);
    const [student] = await toStudents(ctx, cls, [await ctx.people.student(found.id)]);
    return student as Student;
  },

  async "teacher.student.remove"({ classId, studentId }, ctx) {
    const { cls } = await classStudent(ctx, classId, studentId);
    detachFromClass(cls, studentId);
    return { ok: true };
  },

  async "teacher.student.move"({ classId, studentId, targetClassId }, ctx) {
    const { cls } = await classStudent(ctx, classId, studentId);
    const target = await ownClass(ctx, targetClassId);
    if (target.id === cls.id) throw new HttpError("validation", "Choisissez une autre classe");
    detachFromClass(cls, studentId);
    if (!target.studentIds.includes(studentId)) target.studentIds.push(studentId);
    return { ok: true };
  },

  async "teacher.student.regenerateSecret"({ classId, studentId }, ctx) {
    await classStudent(ctx, classId, studentId);
    return ctx.deps.identity.post(`/internal/students/${encodeURIComponent(studentId)}/secret`, SecretImagesSchema, {}, ctx.requestId);
  },

  async "teacher.student.logoutDevices"({ classId, studentId }, ctx) {
    await classStudent(ctx, classId, studentId);
    return ctx.deps.identity.post(`/internal/students/${encodeURIComponent(studentId)}/logout`, OkResultSchema, {}, ctx.requestId);
  },

  async "teacher.student.remind"({ studentId }, ctx) {
    const classes = await ctx.s.classesOf(ctx.principal.id);
    if (!classes.some((c) => c.studentIds.includes(studentId))) notFound("Élève");
    const teacher = await teacherDisplayName(ctx, ctx.principal.id);
    await notify(ctx, [studentId], `${teacher} t'attend pour tes devoirs`, "Petit rappel");
    return { ok: true };
  },

  async "teacher.team.create"({ classId, name }, ctx) {
    const cls = await ownClass(ctx, classId);
    if (cls.teams.length >= 8) throw new HttpError("conflict", "8 équipes au maximum");
    const used = new Set(cls.teams.map((t) => t.color));
    const team: Team = { id: newId("t"), name, color: COLORS.find((c) => !used.has(c)) ?? "teal", memberIds: [], captainId: null };
    cls.teams.push(team);
    return team;
  },

  async "teacher.team.update"(input, ctx) {
    const cls = await ownClass(ctx, input.classId);
    const team = findTeam(cls, input.teamId);
    if (input.name !== undefined) team.name = input.name;
    if (input.memberIds !== undefined) {
      const members = input.memberIds.filter((id) => cls.studentIds.includes(id));
      for (const other of cls.teams) {
        if (other.id === team.id) continue;
        other.memberIds = other.memberIds.filter((id) => !members.includes(id));
        if (other.captainId && !other.memberIds.includes(other.captainId)) other.captainId = other.memberIds[0] ?? null;
      }
      team.memberIds = members;
      if (team.captainId && !members.includes(team.captainId)) team.captainId = members[0] ?? null;
    }
    if (input.captainId !== undefined) {
      if (input.captainId !== null && !team.memberIds.includes(input.captainId)) {
        throw new HttpError("validation", "Le capitaine doit faire partie de l'équipe");
      }
      team.captainId = input.captainId;
    }
    return team;
  },

  async "teacher.team.delete"({ classId, teamId }, ctx) {
    const cls = await ownClass(ctx, classId);
    findTeam(cls, teamId);
    cls.teams = cls.teams.filter((t) => t.id !== teamId);
    return { ok: true };
  },

  async "teacher.teams.shuffle"({ classId }, ctx) {
    const cls = await ownClass(ctx, classId);
    const rng = createRng(randomSeed());
    const count = Math.max(2, cls.teams.length || 4);
    const teams = cls.teams.length
      ? cls.teams
      : Array.from({ length: count }, (_, i): Team => ({ id: newId("t"), name: `Équipe ${String(i + 1)}`, color: COLORS[i % COLORS.length] ?? "teal", memberIds: [], captainId: null }));
    const order = shuffle(rng, cls.studentIds);
    teams.forEach((t) => (t.memberIds = []));
    order.forEach((id, i) => teams[i % teams.length]?.memberIds.push(id));
    teams.forEach((t) => (t.captainId = t.memberIds.length ? (shuffle(rng, t.memberIds)[0] ?? null) : null));
    cls.teams = teams;
    return teams;
  },

  async "teacher.group.create"({ classId, name, memberIds, origin }, ctx) {
    const cls = await ownClass(ctx, classId);
    const members = memberIds.filter((id) => cls.studentIds.includes(id));
    if (!members.length) throw new HttpError("validation", "Choisissez au moins un élève de la classe");
    const group = { id: newId("g"), name, memberIds: members, severity: "warn" as const, origin };
    cls.groups.push(group);
    return group;
  },

  async "teacher.group.delete"({ classId, groupId }, ctx) {
    const cls = await ownClass(ctx, classId);
    if (!cls.groups.some((g) => g.id === groupId)) notFound("Groupe");
    cls.groups = cls.groups.filter((g) => g.id !== groupId);
    return { ok: true };
  },

  async "teacher.announcement.create"({ classId, text, emailParents }, ctx) {
    const cls = await ownClass(ctx, classId);
    const announcement = { id: newId("an"), text, emailParents, createdAt: ctx.now };
    cls.announcements.unshift(announcement);
    const teacher = await teacherDisplayName(ctx, ctx.principal.id);
    await notify(ctx, cls.studentIds, `Message de ${teacher}`, text);
    return announcement;
  },

  async "teacher.chatLog"({ classId }, ctx) {
    await ownClass(ctx, classId);
    const limit = ctx.now - 30 * 86_400_000;
    const [log] = await ctx.s.chatLog(classId);
    return (log?.messages ?? []).filter((m) => m.at >= limit);
  },

  async "teacher.stats"({ classId, period }, ctx) {
    const cls = await ownClass(ctx, classId);
    const students = await ctx.people.ofClass(cls);
    const roadmap = (await ctx.people.roadmaps([cls.roadmapId])).get(cls.roadmapId);
    const factor = period === "month" ? 1 : period === "term" ? 0.94 : 0.9;
    const avg = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
    const weak = [...students].sort((a, b) => (a.skills[3] ?? 0) - (b.skills[3] ?? 0));
    const failedQuestions: [string, string, number][] = [
      ["Q4 · Quelle note dure 4 temps ?", "Étape 7 · quiz", 39],
      ["Clé de fa · la note La3", "Écris le nom des notes · clé de fa", 52],
      ["Quinte ou quarte ?", "Intervalles · quinte et quarte", 55],
      ["Dictée · 3ᵉ note", "Dictée mélodique", 61],
      ["Clapback · carte 2, ligne 4", "Clapback · une main", 64],
    ];
    return {
      className: cls.name,
      kpis: {
        practiceMinutes: Math.round(avg(students.map((s) => s.weekMinutes)) * 2.4 * factor),
        practiceTrend: 18,
        stepsDone: Math.round(avg(students.map((s) => s.step)) * 10) / 10,
        stepsTotal: roadmap?.steps ?? 12,
        roadmapName: roadmap?.name ?? "",
        onTimeRate: cls.submissionRate,
        streakDays: 4.3,
      },
      topics: cls.topics.map((t) => ({ label: t.label, score: Math.round(t.score * (period === "month" ? 1 : 0.97)) })),
      failed: failedQuestions.map(([label, source, rate], i) => ({ label, source, rate, studentIds: weak.slice(0, 3 + (i % 3)).map((s) => s.id) })),
      students: students.map((s) => ({ id: s.id, firstName: s.firstName, tone: s.tone, skills: s.skills, weekMinutes: s.weekMinutes, weekDays: s.weekDays, score: Math.round(avg(s.skills)) })),
      classAverage: SKILL_AXES.map((_, i) => Math.round(avg(students.map((s) => s.skills[i] ?? 0)))),
    };
  },

  async "teacher.roadmap"({ roadmapId, classId }, ctx) {
    const cls = await ownClass(ctx, classId);
    if (cls.roadmapId !== roadmapId) notFound("Feuille de route");
    const [base, students] = await Promise.all([
      ctx.deps.content.get(`/internal/roadmaps/${encodeURIComponent(roadmapId)}/tracking`, RoadmapTrackingBaseSchema, ctx.requestId),
      ctx.people.ofClass(cls),
    ]);
    return {
      ...base,
      className: cls.name,
      positions: base.roadmap.steps.map((st) => ({
        step: st.n,
        students: students.filter((s) => s.step === st.n).map((s) => ({ id: s.id, firstName: s.firstName, tone: s.tone, days: daysSince(ctx.now, s.lastActivityAt) })),
      })),
    };
  },
};
