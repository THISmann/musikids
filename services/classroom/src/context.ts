import {
  ProgressResultSchema,
  RoadmapInfoResultSchema,
  StaffResultSchema,
  StudentsResultSchema,
  type ProgressSummary,
  type StaffInfo,
  type StudentInfo,
} from "@musikids/contracts/internal";
import type { ClassRow } from "@musikids/demo-data/staff/state";
import type { RateLimiter } from "@musikids/security/rateLimiter";
import type { Principal } from "@musikids/service-kit/auth";
import type { Pool } from "@musikids/service-kit/db";
import { notFound } from "@musikids/service-kit/errors";
import type { InternalClient } from "@musikids/service-kit/internal";
import { journal as enqueueJournal } from "@musikids/service-kit/outbox";
import type { ClassroomConfig } from "./config";
import type { ClassroomState } from "./state";

export interface ClassroomDeps {
  pool: Pool;
  config: ClassroomConfig;
  identity: InternalClient;
  content: InternalClient;
  progress: InternalClient;
  lookupLimiter: RateLimiter;
}

/** Élève vu par l'enseignant : profil (identity), progression (progress), devoirs (ce service). */
export interface StudentView extends StudentInfo, ProgressSummary {
  homeworkDone: number;
  homeworkTotal: number;
}

/**
 * Données des autres services pour une requête, mises en cache le temps de
 * la requête : un écran ne déclenche qu'un appel par service.
 */
export class People {
  private readonly deps: ClassroomDeps;
  private readonly s: ClassroomState;
  private readonly requestId: string;
  private readonly studentCache = new Map<string, StudentView>();
  private readonly staffCache = new Map<string, StaffInfo>();
  private readonly roadmapCache = new Map<string, { name: string; steps: number }>();

  constructor(deps: ClassroomDeps, s: ClassroomState, requestId: string) {
    this.deps = deps;
    this.s = s;
    this.requestId = requestId;
  }

  async students(ids: readonly string[]): Promise<Map<string, StudentView>> {
    const missing = [...new Set(ids)].filter((id) => !this.studentCache.has(id));
    if (missing.length) {
      const [{ students }, progress, stats] = await Promise.all([
        this.deps.identity.post("/internal/students/query", StudentsResultSchema, { ids: missing }, this.requestId),
        this.deps.progress.post("/internal/progress/query", ProgressResultSchema, { ids: missing }, this.requestId),
        this.s.studentStats(missing),
      ]);
      for (const info of students) {
        const p = progress.students[info.id];
        const st = stats.find((r) => r.id === info.id);
        this.studentCache.set(info.id, {
          ...info,
          step: p?.step ?? 1,
          lastActivityAt: p?.lastActivityAt ?? info.registeredAt,
          skills: p?.skills ?? [0, 0, 0, 0, 0, 0],
          weekMinutes: p?.weekMinutes ?? 0,
          weekDays: p?.weekDays ?? 0,
          homeworkDone: st?.homeworkDone ?? 0,
          homeworkTotal: st?.homeworkTotal ?? 0,
        });
      }
    }
    return new Map(ids.map((id) => [id, this.studentCache.get(id)]).filter((e): e is [string, StudentView] => e[1] !== undefined));
  }

  /** Élèves d'une classe, dans l'ordre de la classe (les comptes supprimés sont ignorés). */
  async ofClass(cls: ClassRow): Promise<StudentView[]> {
    const map = await this.students(cls.studentIds);
    return cls.studentIds.map((id) => map.get(id)).filter((s): s is StudentView => s !== undefined);
  }

  async student(id: string): Promise<StudentView> {
    return (await this.students([id])).get(id) ?? notFound("Élève");
  }

  async byCode(code: string): Promise<StudentInfo | undefined> {
    const { students } = await this.deps.identity.post("/internal/students/query", StudentsResultSchema, { code }, this.requestId);
    return students[0];
  }

  async staff(ids: readonly string[]): Promise<Map<string, StaffInfo>> {
    const missing = [...new Set(ids)].filter((id) => !this.staffCache.has(id));
    if (missing.length) {
      const { staff } = await this.deps.identity.post("/internal/staff/query", StaffResultSchema, { ids: missing }, this.requestId);
      staff.forEach((s) => this.staffCache.set(s.id, s));
    }
    return new Map(ids.map((id) => [id, this.staffCache.get(id)]).filter((e): e is [string, StaffInfo] => e[1] !== undefined));
  }

  async staffByEmail(email: string): Promise<StaffInfo | undefined> {
    const { staff } = await this.deps.identity.post("/internal/staff/query", StaffResultSchema, { email }, this.requestId);
    return staff[0];
  }

  async roadmaps(ids: readonly string[]): Promise<Map<string, { name: string; steps: number }>> {
    const missing = [...new Set(ids)].filter((id) => !this.roadmapCache.has(id));
    if (missing.length) {
      const { roadmaps } = await this.deps.content.post("/internal/roadmaps/info", RoadmapInfoResultSchema, { ids: missing }, this.requestId);
      Object.entries(roadmaps).forEach(([id, r]) => this.roadmapCache.set(id, r));
    }
    return new Map(ids.map((id) => [id, this.roadmapCache.get(id)]).filter((e): e is [string, { name: string; steps: number }] => e[1] !== undefined));
  }
}

/** Contexte d'une requête authentifiée. */
export interface Ctx {
  principal: Principal;
  s: ClassroomState;
  people: People;
  deps: ClassroomDeps;
  now: number;
  requestId: string;
}

export function journal(ctx: Ctx, action: string, target: string): Promise<void> {
  return enqueueJournal(ctx.s.uow.db, ctx.principal, action, target);
}

/** Une classe d'un autre enseignant répond « introuvable », pas « interdit » : on ne révèle pas son existence. */
export async function ownClass(ctx: Ctx, classId: string): Promise<ClassRow> {
  return (await ctx.s.classesOf(ctx.principal.id)).find((c) => c.id === classId) ?? notFound("Classe");
}

export async function classStudent(ctx: Ctx, classId: string, studentId: string): Promise<{ cls: ClassRow; student: StudentView }> {
  const cls = await ownClass(ctx, classId);
  if (!cls.studentIds.includes(studentId)) notFound("Élève");
  return { cls, student: await ctx.people.student(studentId) };
}

export const DAY_MS = 86_400_000;

export function daysSince(now: number, time: number): number {
  return Math.max(0, Math.floor((now - time) / DAY_MS));
}

/** « M. Martin » : nom affiché de l'enseignant pour les élèves. */
export async function teacherDisplayName(ctx: Pick<Ctx, "people">, teacherId: string): Promise<string> {
  return (await ctx.people.staff([teacherId])).get(teacherId)?.displayName ?? "Ton professeur";
}
