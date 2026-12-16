import type { RateLimiter } from "@musikids/security/rateLimiter";
import type { z } from "../../../../config/zod";
import { ApiError } from "../../ApiClient";
import type { StaffUser } from "../../contracts/auth";
import type { EndpointName, EndpointOutput, Endpoints } from "../../endpoints";
import type { AccountRow } from "../mockDb";
import type { ClassRow, MockState, StudentRow } from "../state";

/** Contexte d'une requête authentifiée sur le serveur simulé. */
export interface Ctx {
  readonly user: StaffUser;
  readonly account: AccountRow;
  readonly state: MockState;
  readonly now: number;
  saveAccount(account: AccountRow): Promise<void>;
  findAccount(id: string): Promise<AccountRow | undefined>;
  /** Révoque les autres sessions du compte (changement de mot de passe…). */
  revokeOtherSessions(): Promise<void>;
  /** Révoque toutes les sessions d'un autre compte (suspension). */
  revokeSessionsOf(accountId: string): Promise<void>;
  /** Freine l'énumération des codes élèves (20 essais ratés / 10 min). */
  readonly lookupLimiter: RateLimiter;
}

export type Handler<K extends EndpointName> = (
  input: z.output<Endpoints[K]["input"]>,
  ctx: Ctx,
) => EndpointOutput<K> | Promise<EndpointOutput<K>>;

export type Handlers<K extends EndpointName = EndpointName> = { [P in K]: Handler<P> };

/**
 * Une ressource d'un autre enseignant répond « introuvable », pas
 * « interdit » : on ne révèle pas son existence.
 */
export function notFound(what = "Élément"): never {
  throw new ApiError("not_found", `${what} introuvable`);
}

export function ownClass(ctx: Ctx, classId: string): ClassRow {
  const found = ctx.state.classes.find((c) => c.id === classId && c.teacherId === ctx.user.id);
  return found ?? notFound("Classe");
}

export function student(ctx: Ctx, id: string): StudentRow {
  return ctx.state.students.find((s) => s.id === id) ?? notFound("Élève");
}

export function classStudent(ctx: Ctx, classId: string, studentId: string): { cls: ClassRow; student: StudentRow } {
  const cls = ownClass(ctx, classId);
  if (!cls.studentIds.includes(studentId)) notFound("Élève");
  return { cls, student: student(ctx, studentId) };
}

export function shortName(user: Pick<StaffUser, "firstName" | "lastName">): string {
  return `${user.firstName} ${user.lastName.charAt(0)}.`;
}

/** Journal des modifications de contenu (12.4) : auteur, date, action. */
export function journal(ctx: Ctx, action: string, target: string): void {
  ctx.state.journal.unshift({
    id: `j-${String(ctx.now)}-${String(ctx.state.journal.length)}`,
    at: ctx.now,
    author: `${ctx.user.firstName} ${ctx.user.lastName}`,
    tone: ctx.user.tone,
    action,
    target,
  });
  ctx.state.journal.length = Math.min(ctx.state.journal.length, 500);
}

export function newId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `${prefix}-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export const DAY_MS = 86_400_000;

export function daysSince(now: number, time: number): number {
  return Math.max(0, Math.floor((now - time) / DAY_MS));
}
