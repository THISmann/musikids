import { createRng, randomSeed, shuffle } from "@musikids/music-core/music/random";
import { ApiError } from "../../ApiClient";
import { SECRET_IMAGES, type ClassSummary, type Student, type Team } from "../../contracts/classes";
import type { ClassColor, Level } from "../../contracts/common";
import { SKILL_AXES } from "../../contracts/stats";
import type { ClassRow, StudentRow } from "../state";
import { classStudent, daysSince, newId, ownClass, type Ctx, type Handlers } from "./context";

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

/** « Jeu. 17 h » */
export function shortSlot(time: number): string {
  const d = new Date(time);
  const minutes = d.getMinutes() ? String(d.getMinutes()).padStart(2, "0") : "";
  return `${WEEKDAYS_SHORT[d.getDay()] ?? ""} ${String(d.getHours())} h${minutes ? ` ${minutes}` : ""}`;
}

export function weekdayName(time: number): string {
  return WEEKDAYS[new Date(time).getDay()] ?? "";
}

export function teacherClasses(ctx: Ctx): ClassRow[] {
  return ctx.state.classes.filter((c) => c.teacherId === ctx.user.id);
}

export function classSummary(ctx: Ctx, cls: ClassRow): ClassSummary {
  const quiz = ctx.state.quizzes
    .filter((q) => q.classId === cls.id && (q.status === "scheduled" || q.status === "open") && q.scheduledAt !== null)
    .sort((a, b) => (a.scheduledAt ?? 0) - (b.scheduledAt ?? 0))[0];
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
    activeHomework: ctx.state.homework.filter((h) => h.classId === cls.id && h.status === "active").length,
    nextQuiz: quiz?.scheduledAt ? `Quiz ${weekdayName(quiz.scheduledAt)}` : null,
    submissionRate: cls.submissionRate,
    averageScore: cls.averageScore,
    weakTopic: cls.weakTopic,
    roadmapId: cls.roadmapId,
  };
}

export function toStudent(ctx: Ctx, s: StudentRow, cls: ClassRow): Student {
  const roadmap = ctx.state.roadmaps.find((r) => r.id === cls.roadmapId);
  return {
    id: s.id,
    code: s.code,
    firstName: s.firstName,
    age: s.age,
    tone: s.tone,
    instrument: s.instrument,
    level: s.level,
    roadmap: { name: roadmap?.name ?? "—", step: s.step, total: roadmap?.stepsList.length ?? 12 },
    lastActivityDays: daysSince(ctx.now, s.lastActivityAt),
    homeworkDone: s.homeworkDone,
    homeworkTotal: s.homeworkTotal,
    device: s.device,
    registeredAt: s.registeredAt,
  };
}

function studentsOf(ctx: Ctx, cls: ClassRow): StudentRow[] {
  return cls.studentIds.map((id) => ctx.state.students.find((s) => s.id === id)).filter((s): s is StudentRow => s !== undefined);
}

function detachFromClass(cls: ClassRow, studentId: string) {
  cls.studentIds = cls.studentIds.filter((id) => id !== studentId);
  for (const team of cls.teams) {
    team.memberIds = team.memberIds.filter((id) => id !== studentId);
    if (team.captainId === studentId) team.captainId = team.memberIds[0] ?? null;
  }
  for (const group of cls.groups) group.memberIds = group.memberIds.filter((id) => id !== studentId);
  cls.groups = cls.groups.filter((g) => g.memberIds.length > 0);
}

function findTeam(cls: ClassRow, teamId: string): Team {
  const team = cls.teams.find((t) => t.id === teamId);
  if (!team) throw new ApiError("not_found", "Équipe introuvable");
  return team;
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
  | "teacher.stats";

export const classHandlers: Handlers<ClassEndpoints> = {
  "teacher.dashboard"(_input, ctx) {
    const classes = teacherClasses(ctx);
    const pending = ctx.state.corrections.filter((c) => c.teacherId === ctx.user.id && c.status === "pending");
    const week = ctx.now + 7 * 86_400_000;
    const due = ctx.state.homework
      .filter((h) => h.teacherId === ctx.user.id && h.status === "active" && h.dueAt > ctx.now && h.dueAt < week)
      .sort((a, b) => a.dueAt - b.dueAt);
    const inactive = classes
      .flatMap((cls) => studentsOf(ctx, cls).map((s) => ({ s, cls })))
      .map(({ s, cls }) => ({ studentId: s.id, firstName: s.firstName, tone: s.tone, className: cls.name, days: daysSince(ctx.now, s.lastActivityAt) }))
      .filter((s) => s.days >= INACTIVE_DAYS)
      .sort((a, b) => b.days - a.days);
    const quiz = ctx.state.quizzes
      .filter((q) => q.teacherId === ctx.user.id && (q.status === "scheduled" || q.status === "open") && q.scheduledAt !== null)
      .sort((a, b) => (a.scheduledAt ?? 0) - (b.scheduledAt ?? 0))[0];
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
      classes: classes.map((c) => classSummary(ctx, c)),
      todo: pending.slice(0, 3).map((c) => ({
        correctionId: c.id,
        firstName: c.firstName,
        tone: c.tone,
        label: `${c.homeworkTitle} · ${c.kind === "audio" ? "audio" : "photo"}`,
      })),
      topics: { className: first?.name ?? "", items: topics },
      inactive,
    };
  },

  "teacher.classes"(_input, ctx) {
    return teacherClasses(ctx).map((c) => classSummary(ctx, c));
  },

  "teacher.class"({ classId }, ctx) {
    const cls = ownClass(ctx, classId);
    return {
      ...classSummary(ctx, cls),
      students: studentsOf(ctx, cls).map((s) => toStudent(ctx, s, cls)),
      teams: cls.teams,
      groups: cls.groups,
      announcements: cls.announcements,
    };
  },

  "teacher.class.create"(input, ctx) {
    if (teacherClasses(ctx).some((c) => c.name.toLowerCase() === input.name.toLowerCase() && c.year === input.year)) {
      throw new ApiError("conflict", "Vous avez déjà une classe de ce nom cette année");
    }
    const co = input.coTeacherEmail ? ctx.state.teachers.find((t) => t.email === input.coTeacherEmail.toLowerCase()) : undefined;
    const cls: ClassRow = {
      id: newId("c"),
      teacherId: ctx.user.id,
      name: input.name,
      color: input.color,
      illustration: input.illustration,
      schedule: input.schedule,
      year: input.year,
      level: input.level,
      instrument: input.instrument,
      coTeacher: co ? co.name : input.coTeacherEmail || null,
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
    ctx.state.classes.push(cls);
    return classSummary(ctx, cls);
  },

  "teacher.class.update"(input, ctx) {
    const cls = ownClass(ctx, input.classId);
    if (input.ranking !== undefined) cls.ranking = input.ranking;
    if (input.chatMode !== undefined) cls.chatMode = input.chatMode;
    if (input.name !== undefined) cls.name = input.name;
    if (input.schedule !== undefined) cls.schedule = input.schedule;
    return classSummary(ctx, cls);
  },

  async "teacher.student.lookup"({ classId, code }, ctx) {
    const cls = ownClass(ctx, classId);
    const key = `lookup:${ctx.user.id}`;
    const check = await ctx.lookupLimiter.check(key);
    if (!check.allowed) throw new ApiError("rate_limited", "Trop de recherches", { retryAfterMs: check.retryAfterMs });
    const found = ctx.state.students.find((s) => s.code === code);
    if (!found) {
      await ctx.lookupLimiter.fail(key);
      throw new ApiError("not_found", "Aucun élève ne correspond à ce code");
    }
    return {
      firstName: found.firstName,
      age: found.age,
      tone: found.tone,
      instrument: found.instrument,
      level: found.level,
      registeredAt: found.registeredAt,
      parentValidated: found.parentValidated,
      alreadyInClass: cls.studentIds.includes(found.id),
      otherClasses: ctx.state.classes.filter((c) => c.id !== cls.id && c.studentIds.includes(found.id)).length,
    };
  },

  "teacher.student.add"({ classId, code }, ctx) {
    const cls = ownClass(ctx, classId);
    const found = ctx.state.students.find((s) => s.code === code);
    if (!found) throw new ApiError("not_found", "Aucun élève ne correspond à ce code");
    if (!found.parentValidated) throw new ApiError("conflict", "Le compte attend la validation d'un parent");
    if (cls.studentIds.includes(found.id)) throw new ApiError("conflict", "Cet élève est déjà dans la classe");
    if (cls.studentIds.length >= 40) throw new ApiError("conflict", "Une classe compte au plus 40 élèves");
    cls.studentIds.push(found.id);
    return toStudent(ctx, found, cls);
  },

  "teacher.student.remove"({ classId, studentId }, ctx) {
    const { cls } = classStudent(ctx, classId, studentId);
    detachFromClass(cls, studentId);
    return { ok: true };
  },

  "teacher.student.move"({ classId, studentId, targetClassId }, ctx) {
    const { cls } = classStudent(ctx, classId, studentId);
    const target = ownClass(ctx, targetClassId);
    if (target.id === cls.id) throw new ApiError("validation", "Choisissez une autre classe");
    detachFromClass(cls, studentId);
    if (!target.studentIds.includes(studentId)) target.studentIds.push(studentId);
    return { ok: true };
  },

  "teacher.student.regenerateSecret"({ classId, studentId }, ctx) {
    const { student } = classStudent(ctx, classId, studentId);
    const images = shuffle(createRng(randomSeed()), [...SECRET_IMAGES]).slice(0, 3);
    student.secretImages = images;
    student.device = null;
    return { images };
  },

  "teacher.student.logoutDevices"({ classId, studentId }, ctx) {
    const { student } = classStudent(ctx, classId, studentId);
    student.device = null;
    return { ok: true };
  },

  "teacher.student.remind"({ studentId }, ctx) {
    if (!teacherClasses(ctx).some((c) => c.studentIds.includes(studentId))) throw new ApiError("not_found", "Élève introuvable");
    return { ok: true };
  },

  "teacher.team.create"({ classId, name }, ctx) {
    const cls = ownClass(ctx, classId);
    if (cls.teams.length >= 8) throw new ApiError("conflict", "8 équipes au maximum");
    const used = new Set(cls.teams.map((t) => t.color));
    const team: Team = { id: newId("t"), name, color: COLORS.find((c) => !used.has(c)) ?? "teal", memberIds: [], captainId: null };
    cls.teams.push(team);
    return team;
  },

  "teacher.team.update"(input, ctx) {
    const cls = ownClass(ctx, input.classId);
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
        throw new ApiError("validation", "Le capitaine doit faire partie de l'équipe");
      }
      team.captainId = input.captainId;
    }
    return team;
  },

  "teacher.team.delete"({ classId, teamId }, ctx) {
    const cls = ownClass(ctx, classId);
    findTeam(cls, teamId);
    cls.teams = cls.teams.filter((t) => t.id !== teamId);
    return { ok: true };
  },

  "teacher.teams.shuffle"({ classId }, ctx) {
    const cls = ownClass(ctx, classId);
    const rng = createRng(randomSeed());
    const count = Math.max(2, cls.teams.length || 4);
    const teams = cls.teams.length ? cls.teams : Array.from({ length: count }, (_, i): Team => ({ id: newId("t"), name: `Équipe ${String(i + 1)}`, color: COLORS[i % COLORS.length] ?? "teal", memberIds: [], captainId: null }));
    const order = shuffle(rng, cls.studentIds);
    teams.forEach((t) => (t.memberIds = []));
    order.forEach((id, i) => teams[i % teams.length]?.memberIds.push(id));
    teams.forEach((t) => (t.captainId = t.memberIds.length ? (shuffle(rng, t.memberIds)[0] ?? null) : null));
    cls.teams = teams;
    return teams;
  },

  "teacher.group.create"({ classId, name, memberIds, origin }, ctx) {
    const cls = ownClass(ctx, classId);
    const members = memberIds.filter((id) => cls.studentIds.includes(id));
    if (!members.length) throw new ApiError("validation", "Choisissez au moins un élève de la classe");
    const group = { id: newId("g"), name, memberIds: members, severity: "warn" as const, origin };
    cls.groups.push(group);
    return group;
  },

  "teacher.group.delete"({ classId, groupId }, ctx) {
    const cls = ownClass(ctx, classId);
    if (!cls.groups.some((g) => g.id === groupId)) throw new ApiError("not_found", "Groupe introuvable");
    cls.groups = cls.groups.filter((g) => g.id !== groupId);
    return { ok: true };
  },

  "teacher.announcement.create"({ classId, text, emailParents }, ctx) {
    const cls = ownClass(ctx, classId);
    const announcement = { id: newId("an"), text, emailParents, createdAt: ctx.now };
    cls.announcements.unshift(announcement);
    return announcement;
  },

  "teacher.chatLog"({ classId }, ctx) {
    ownClass(ctx, classId);
    const limit = ctx.now - 30 * 86_400_000;
    return (ctx.state.chatLogs[classId] ?? []).filter((m) => m.at >= limit);
  },

  "teacher.stats"({ classId, period }, ctx) {
    const cls = ownClass(ctx, classId);
    const students = studentsOf(ctx, cls);
    const roadmap = ctx.state.roadmaps.find((r) => r.id === cls.roadmapId);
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
        stepsTotal: roadmap?.stepsList.length ?? 12,
        roadmapName: roadmap?.name ?? "",
        onTimeRate: cls.submissionRate,
        streakDays: 4.3,
      },
      topics: cls.topics.map((t) => ({ label: t.label, score: Math.round(t.score * (period === "month" ? 1 : 0.97)) })),
      failed: failedQuestions.map(([label, source, rate], i) => ({ label, source, rate, studentIds: weak.slice(0, 3 + (i % 3)).map((s) => s.id) })),
      students: students.map((s) => ({
        id: s.id,
        firstName: s.firstName,
        tone: s.tone,
        skills: s.skills,
        weekMinutes: s.weekMinutes,
        weekDays: s.weekDays,
        score: Math.round(avg(s.skills)),
      })),
      classAverage: SKILL_AXES.map((_, i) => Math.round(avg(students.map((s) => s.skills[i] ?? 0)))),
    };
  },
};
