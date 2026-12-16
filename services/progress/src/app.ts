import type { FastifyInstance } from "fastify";
import { CurriculumStepsSchema, ProgressQuerySchema, type ProgressSummary } from "@musikids/contracts/internal";
import { StepProgressSchema } from "@musikids/contracts/student/contracts";
import { POINTS } from "@musikids/contracts/practice";
import { awardPoints, registerPracticeInternal, registerPracticeRoutes } from "./practice";
import { createSeedState } from "@musikids/demo-data/staff/index";
import { hashSeed } from "@musikids/demo-data/staff/teaching";
import { quizPassed } from "@musikids/music-core/exercises/scoring";
import { authenticate, guardInternal } from "@musikids/service-kit/auth";
import { commonEnv, dbEnv, loadEnv, readPem } from "@musikids/service-kit/config";
import { createPool, DocTable, docTableSql, migrate, tx, type Migration, type Pool } from "@musikids/service-kit/db";
import { HttpError } from "@musikids/service-kit/errors";
import { InternalClient } from "@musikids/service-kit/internal";
import { JwtVerifier } from "@musikids/service-kit/jwt";
import { createService, type ServiceHandle } from "@musikids/service-kit/server";
import { z } from "zod";

export type ProgressConfig = ReturnType<typeof loadProgressConfig>;

export function loadProgressConfig(env: NodeJS.ProcessEnv = process.env) {
  return loadEnv({ ...commonEnv, ...dbEnv, CONTENT_URL: z.url() }, env);
}

/** Durée de validité de la liste des étapes connues (le cursus change rarement). */
const STEPS_TTL_MS = 60_000;

/**
 * Étapes du cursus, lues chez `content` et gardées une minute. Sans cette
 * vérification, un élève pourrait inscrire « solfege-99 » réussie et sauter
 * tout le parcours, ou remplir la base d'étapes inventées.
 */
export class KnownSteps {
  private readonly content: InternalClient;
  private cache: { ids: Set<string>; at: number } | null = null;

  constructor(content: InternalClient) {
    this.content = content;
  }

  async has(stepId: string, requestId: string): Promise<boolean> {
    if (!this.cache || Date.now() - this.cache.at > STEPS_TTL_MS) {
      try {
        const { ids } = await this.content.get("/internal/curriculum/steps", CurriculumStepsSchema, requestId);
        // Une liste vide n'est jamais légitime (cursus en cours d'amorçage) : on ne la met pas en cache.
        if (ids.length) this.cache = { ids: new Set(ids), at: Date.now() };
      } catch {
        // `content` momentanément indisponible : on garde l'ancien cache s'il existe.
      }
    }
    // Sans cursus connu (démarrage, panne de `content`), on n'empêche pas l'élève d'avancer.
    return this.cache ? this.cache.ids.has(stepId) : true;
  }
}

interface SummaryDoc extends ProgressSummary {
  id: string;
}

const summaries = new DocTable<SummaryDoc>("summaries");

const migrations: Migration[] = [
  {
    id: "001_init",
    sql: [
      docTableSql("summaries"),
      `CREATE TABLE step_progress (
        student_id text NOT NULL,
        step_id text NOT NULL,
        best_score smallint NOT NULL CHECK (best_score BETWEEN 0 AND 10),
        passed boolean NOT NULL,
        updated_at bigint NOT NULL,
        PRIMARY KEY (student_id, step_id)
      );`,
    ].join("\n"),
  },
  {
    id: "002_points_practice",
    sql: `
      CREATE TABLE point_events (
        student_id text NOT NULL,
        kind text NOT NULL,
        ref text NOT NULL,
        day text NOT NULL,
        points integer NOT NULL CHECK (points >= 0),
        at bigint NOT NULL,
        PRIMARY KEY (student_id, kind, ref, day)
      );
      CREATE INDEX point_events_student_at ON point_events (student_id, at DESC);
      CREATE TABLE practice_log (
        student_id text NOT NULL,
        day text NOT NULL,
        ref text NOT NULL,
        score real NOT NULL CHECK (score BETWEEN 0 AND 1),
        minutes integer NOT NULL DEFAULT 0,
        at bigint NOT NULL,
        PRIMARY KEY (student_id, day, ref)
      );`,
  },
];

const StepIdSchema = z.string().regex(/^[a-z0-9-]{1,40}$/, "Étape invalide");
const SOLFEGE_STEP = /^solfege-(\d{1,2})$/;
/** Minutes de pratique comptées pour un quiz d'étape terminé. */
const QUIZ_MINUTES = 3;

/** Progression de démonstration : les étapes passées correspondent à l'étape de chaque élève. */
async function seedDemo(pool: Pool, now = Date.now()): Promise<boolean> {
  if ((await summaries.count(pool)) > 0) return false;
  const { students } = createSeedState(now);
  await tx(pool, async (db) => {
    for (const s of students) {
      await summaries.put(db, { id: s.id, step: s.step, lastActivityAt: s.lastActivityAt, skills: s.skills, weekMinutes: s.weekMinutes, weekDays: s.weekDays });
      const passed: [string, number][] =
        s.code === "LEA-4821"
          ? [["solfege-1", 9], ["solfege-2", 8], ["solfege-3", 9], ["solfege-4", 10], ["solfege-5", 9], ["solfege-6", 8], ["piano-1", 8], ["piano-2", 7]]
          : Array.from({ length: s.step - 1 }, (_, i): [string, number] => [`solfege-${String(i + 1)}`, 7 + (hashSeed(`${s.id}:${String(i)}`) % 4)]);
      for (const [stepId, score] of passed) {
        await db.query("INSERT INTO step_progress (student_id, step_id, best_score, passed, updated_at) VALUES ($1, $2, $3, true, $4)", [s.id, stepId, score, s.lastActivityAt]);
      }
    }
  });
  return true;
}

function registerRoutes(app: FastifyInstance, pool: Pool, verifier: JwtVerifier, token: string, steps: KnownSteps): void {
  app.get("/v1/me/progress", async (request) => {
    const { id } = authenticate(verifier, request, ["student"]);
    const { rows } = await pool.query<{ step_id: string; best_score: number; passed: boolean }>(
      "SELECT step_id, best_score, passed FROM step_progress WHERE student_id = $1 ORDER BY step_id",
      [id],
    );
    return rows.map((r) => StepProgressSchema.parse({ stepId: r.step_id, bestScore: r.best_score, passed: r.passed }));
  });

  /** Résultat d'un quiz d'étape : on garde le meilleur score ; une étape passée le reste. */
  app.post("/v1/me/progress/:stepId", async (request) => {
    const { id } = authenticate(verifier, request, ["student"]);
    const parsedStep = StepIdSchema.safeParse((request.params as { stepId?: unknown }).stepId);
    const parsedScore = z.object({ score: z.number().int().min(0).max(10) }).safeParse(request.body);
    if (!parsedStep.success || !parsedScore.success) throw new HttpError("validation", "Résultat invalide");
    const stepId = parsedStep.data;
    if (!(await steps.has(stepId, request.id))) throw new HttpError("not_found", "Étape introuvable");
    const score = parsedScore.data.score;
    const now = Date.now();
    const day = new Date(now).toISOString().slice(0, 10);
    return tx(pool, async (db) => {
      const { rows } = await db.query<{ best_score: number; passed: boolean }>(
        `INSERT INTO step_progress (student_id, step_id, best_score, passed, updated_at) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (student_id, step_id) DO UPDATE SET best_score = GREATEST(step_progress.best_score, EXCLUDED.best_score),
           passed = step_progress.passed OR EXCLUDED.passed, updated_at = EXCLUDED.updated_at
         RETURNING best_score, passed`,
        [id, stepId, score, quizPassed(score), now],
      );
      const row = rows[0];
      if (!row) throw new HttpError("server", "Écriture impossible");
      // Points : le meilleur score du jour pour ce quiz, et un bonus à la première réussite.
      await awardPoints(db, id, "quiz", stepId, day, score, now);
      if (row.passed) await awardPoints(db, id, "pass", stepId, "-", POINTS.quizPass, now);
      const summary = (await summaries.lock(db, id)) ?? { id, step: 1, lastActivityAt: now, skills: [0, 0, 0, 0, 0, 0], weekMinutes: 0, weekDays: 0 };
      const solfege = SOLFEGE_STEP.exec(stepId);
      if (row.passed && solfege) summary.step = Math.max(summary.step, Number(solfege[1]) + 1);
      if (new Date(summary.lastActivityAt).toDateString() !== new Date(now).toDateString()) summary.weekDays = Math.min(7, summary.weekDays + 1);
      summary.lastActivityAt = now;
      summary.weekMinutes += QUIZ_MINUTES;
      await summaries.put(db, summary);
      return StepProgressSchema.parse({ stepId, bestScore: row.best_score, passed: row.passed });
    });
  });

  registerPracticeRoutes(app, pool, verifier, steps);

  void app.register(
    async (scope) => {
      guardInternal(scope, token);
      registerPracticeInternal(scope, pool);
      scope.post("/progress/query", async (request) => {
        const parsed = ProgressQuerySchema.safeParse(request.body);
        if (!parsed.success) throw new HttpError("validation", "Requête invalide");
        const rows = await summaries.listIn(pool, "id", parsed.data.ids);
        return { students: Object.fromEntries(rows.map(({ id, ...summary }) => [id, summary])) };
      });
    },
    { prefix: "/internal" },
  );
}

export async function createProgressService(config: ProgressConfig): Promise<ServiceHandle> {
  const pool = createPool(config.DATABASE_URL, "progress");
  await migrate(pool, migrations);
  if (config.SEED_DEMO) await seedDemo(pool);
  const app = createService({ name: "progress", logLevel: config.LOG_LEVEL, readiness: async () => void (await pool.query("SELECT 1")) });
  const steps = new KnownSteps(new InternalClient(config.CONTENT_URL, config.INTERNAL_TOKEN, "content"));
  registerRoutes(app, pool, new JwtVerifier(readPem(config.JWT_PUBLIC_KEY)), config.INTERNAL_TOKEN, steps);
  return {
    app,
    close: async () => {
      await app.close();
      await pool.end();
    },
  };
}
