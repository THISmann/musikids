import type { FastifyInstance } from "fastify";
import {
  ActivityRequestSchema,
  DAILY_ITEMS,
  DaySchema,
  dailyKindOf,
  dailyPlan,
  dailyPoints,
  exercisePoints,
  POINTS,
  PracticeQuerySchema,
  streakOf,
  type DailyDay,
  type DailyState,
  type PointsSummary,
  type PracticeStats,
} from "@musikids/contracts/practice";
import { InstrumentSchema } from "@musikids/contracts/staff/common";
import { authenticate } from "@musikids/service-kit/auth";
import { tx, type Pool, type Queryable } from "@musikids/service-kit/db";
import { HttpError } from "@musikids/service-kit/errors";
import type { JwtVerifier } from "@musikids/service-kit/jwt";
import { z } from "zod";
import type { KnownSteps } from "./app";

/**
 * Points et pratique quotidienne (règles dans `@musikids/contracts/practice`).
 * Un événement de points est unique par (élève, type, activité, jour) : on
 * garde le meilleur résultat du jour, refaire un exercice n'ajoute rien.
 */
const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

/** Points d'une activité : le plus haut du jour est gardé. */
export async function awardPoints(db: Queryable, studentId: string, kind: string, ref: string, day: string, points: number, at: number): Promise<void> {
  await db.query(
    `INSERT INTO point_events (student_id, kind, ref, day, points, at) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (student_id, kind, ref, day) DO UPDATE SET points = GREATEST(point_events.points, EXCLUDED.points),
       at = CASE WHEN EXCLUDED.points > point_events.points THEN EXCLUDED.at ELSE point_events.at END`,
    [studentId, kind, ref, day, Math.max(0, Math.round(points)), at],
  );
}

/** Le jour envoyé par l'appareil (heure locale) doit être proche de celui du serveur. */
function checkDay(day: string, now: number): void {
  const at = Date.parse(`${day}T12:00:00Z`);
  if (!Number.isFinite(at) || Math.abs(at - now) > 1.5 * DAY_MS) throw new HttpError("validation", "Date de l'appareil incorrecte");
}

async function pointsSummary(db: Queryable, studentId: string, day: string, now: number): Promise<PointsSummary> {
  const { rows } = await db.query<{ total: number; today: number; week: number }>(
    `SELECT COALESCE(sum(points), 0)::int AS total,
            COALESCE(sum(points) FILTER (WHERE day = $2 OR (day = '-' AND at >= $3)), 0)::int AS today,
            COALESCE(sum(points) FILTER (WHERE at >= $4), 0)::int AS week
     FROM point_events WHERE student_id = $1`,
    [studentId, day, now - DAY_MS, now - WEEK_MS],
  );
  const recent = await db.query<{ kind: string; ref: string; points: number; at: string }>(
    "SELECT kind, ref, points, at FROM point_events WHERE student_id = $1 AND points > 0 ORDER BY at DESC LIMIT 20",
    [studentId],
  );
  const sums = rows[0] ?? { total: 0, today: 0, week: 0 };
  return { ...sums, recent: recent.rows.map((r) => ({ kind: r.kind, ref: r.ref, points: r.points, at: Number(r.at) })) };
}

interface LogRow {
  student_id: string;
  day: string;
  ref: string;
  score: number;
  minutes: number;
  at: string;
}

function daysOf(rows: readonly LogRow[], fromDay: string, count: number): DailyDay[] {
  const start = Date.parse(`${fromDay}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) => {
    const day = new Date(start + i * DAY_MS).toISOString().slice(0, 10);
    const done = rows.filter((r) => r.day === day);
    return {
      day,
      done: done.length,
      total: DAILY_ITEMS,
      score: done.length ? done.reduce((s, r) => s + r.score, 0) / done.length : 0,
      minutes: done.reduce((s, r) => s + r.minutes, 0),
    };
  });
}

const shift = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

async function dailyState(db: Queryable, studentId: string, day: string, now: number): Promise<DailyState> {
  const from = shift(day, -29);
  const { rows } = await db.query<LogRow>("SELECT * FROM practice_log WHERE student_id = $1 AND day >= $2 AND day <= $3 ORDER BY at", [studentId, from, day]);
  const all = await db.query<{ day: string }>("SELECT DISTINCT day FROM practice_log WHERE student_id = $1 AND day >= $2", [studentId, shift(day, -400)]);
  return {
    day,
    entries: rows.filter((r) => r.day === day).map((r) => ({ ref: r.ref, score: r.score, minutes: r.minutes, at: Number(r.at) })),
    history: daysOf(rows, from, 30),
    streak: streakOf(
      all.rows.map((r) => r.day),
      day,
    ),
    points: await pointsSummary(db, studentId, day, now),
  };
}

const DayQuery = z.object({ day: DaySchema });

export function registerPracticeRoutes(app: FastifyInstance, pool: Pool, verifier: JwtVerifier, steps: KnownSteps): void {
  app.get("/v1/me/points", async (request) => {
    const { id } = authenticate(verifier, request, ["student"]);
    const { day } = DayQuery.parse(request.query);
    return pointsSummary(pool, id, day, Date.now());
  });

  app.get("/v1/me/daily", async (request) => {
    const { id } = authenticate(verifier, request, ["student"]);
    const parsed = DayQuery.safeParse(request.query);
    if (!parsed.success) throw new HttpError("validation", "Date invalide");
    const now = Date.now();
    checkDay(parsed.data.day, now);
    return dailyState(pool, id, parsed.data.day, now);
  });

  /** Une activité terminée : exercice d'atelier (et du programme quotidien), leçon lue, ou pratique de l'instrument. */
  app.post("/v1/me/activity", async (request) => {
    const { id } = authenticate(verifier, request, ["student"]);
    const parsed = ActivityRequestSchema.safeParse(request.body);
    if (!parsed.success) throw new HttpError("validation", "Activité invalide");
    const activity = parsed.data;
    const now = Date.now();
    checkDay(activity.day, now);
    if (activity.kind === "lesson" && !(await steps.has(activity.ref, request.id))) throw new HttpError("not_found", "Leçon introuvable");

    return tx(pool, async (db) => {
      const logDaily = async (instrument: z.infer<typeof InstrumentSchema>, ref: string, ratio: number, minutes: number) => {
        // Seuls les exercices du programme du jour comptent pour la pratique quotidienne.
        if (!dailyPlan(instrument, activity.day).some((item) => item.ref === ref)) return;
        await db.query(
          `INSERT INTO practice_log (student_id, day, ref, score, minutes, at) VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (student_id, day, ref) DO UPDATE SET score = GREATEST(practice_log.score, EXCLUDED.score),
             minutes = GREATEST(practice_log.minutes, EXCLUDED.minutes), at = EXCLUDED.at`,
          [id, activity.day, ref, ratio, minutes, now],
        );
        await awardPoints(db, id, "daily", ref, activity.day, dailyPoints(ratio), now);
        const { rows } = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM practice_log WHERE student_id = $1 AND day = $2", [id, activity.day]);
        if ((rows[0]?.n ?? 0) >= DAILY_ITEMS) await awardPoints(db, id, "daily-bonus", "programme", activity.day, POINTS.dailyBonus, now);
      };

      if (activity.kind === "exercise") {
        // Les exercices de lecture rythmique par ligne (« rread:… ») comptent avec leur série.
        const ref = activity.ref.split(":")[0] as string;
        await awardPoints(db, id, "exercise", ref, activity.day, exercisePoints(activity.ratio), now);
        if (activity.instrument) await logDaily(activity.instrument, ref, activity.ratio, 0);
      } else if (activity.kind === "lesson") {
        await awardPoints(db, id, "lesson", activity.ref, "-", POINTS.lesson, now);
      } else {
        await logDaily(activity.instrument, "play", activity.ratio, activity.minutes);
      }
      return dailyState(db, id, activity.day, now);
    });
  });
}

export function registerPracticeInternal(scope: FastifyInstance, pool: Pool): void {
  scope.post("/practice/query", async (request) => {
    const parsed = PracticeQuerySchema.safeParse(request.body);
    if (!parsed.success) throw new HttpError("validation", "Requête invalide");
    const { ids, today } = parsed.data;
    const now = Date.now();
    if (!ids.length) return { students: {} };
    const from = shift(today, -13);
    const [points, logs, allDays] = await Promise.all([
      pool.query<{ student_id: string; total: number; week: number }>(
        "SELECT student_id, sum(points)::int AS total, COALESCE(sum(points) FILTER (WHERE at >= $2), 0)::int AS week FROM point_events WHERE student_id = ANY($1) GROUP BY student_id",
        [ids, now - WEEK_MS],
      ),
      pool.query<LogRow>("SELECT * FROM practice_log WHERE student_id = ANY($1) AND day >= $2 AND day <= $3", [ids, from, today]),
      pool.query<{ student_id: string; day: string; at: string }>(
        "SELECT student_id, day, max(at) AS at FROM practice_log WHERE student_id = ANY($1) AND day >= $2 GROUP BY student_id, day",
        [ids, shift(today, -400)],
      ),
    ]);
    const students: Record<string, PracticeStats> = {};
    for (const id of ids) {
      const mine = logs.rows.filter((r) => r.student_id === id);
      const days = allDays.rows.filter((r) => r.student_id === id);
      const byKind: Record<string, number[]> = {};
      for (const r of mine) (byKind[dailyKindOf(r.ref)] ??= []).push(r.score);
      const p = points.rows.find((r) => r.student_id === id);
      students[id] = {
        points: p?.total ?? 0,
        weekPoints: p?.week ?? 0,
        streak: streakOf(
          days.map((d) => d.day),
          today,
        ),
        days: daysOf(mine, from, 14),
        byKind: Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, v.reduce((s, x) => s + x, 0) / v.length])),
        lastAt: days.length ? Math.max(...days.map((d) => Number(d.at))) : null,
      };
    }
    return { students };
  });
}
