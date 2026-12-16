import type { FastifyInstance } from "fastify";
import { JournalEventSchema, OkResultSchema, type JournalEvent } from "@musikids/contracts/internal";
import type { GlobalStats, JournalEntry, Report } from "@musikids/contracts/staff/admin";
import { endpoints } from "@musikids/contracts/staff/endpoints";
import { createSeedState } from "@musikids/demo-data/staff/index";
import { guardInternal, type Principal } from "@musikids/service-kit/auth";
import { commonEnv, dbEnv, loadEnv, readPem } from "@musikids/service-kit/config";
import { createPool, DocTable, docTableSql, KvTable, kvTableSql, migrate, tx, type Migration, type Pool, type Queryable } from "@musikids/service-kit/db";
import { registerEndpointsWith, type HandlerMap } from "@musikids/service-kit/endpoints";
import { HttpError, notFound } from "@musikids/service-kit/errors";
import { randomToken } from "@musikids/service-kit/ids";
import { InternalClient } from "@musikids/service-kit/internal";
import { JwtVerifier } from "@musikids/service-kit/jwt";
import { createService, type ServiceHandle } from "@musikids/service-kit/server";
import { uowRunner, type UnitOfWork } from "@musikids/service-kit/uow";
import { z } from "zod";

export type AuditConfig = ReturnType<typeof loadAuditConfig>;

export function loadAuditConfig(env: NodeJS.ProcessEnv = process.env) {
  return loadEnv({ ...commonEnv, ...dbEnv, CLASSROOM_URL: z.url() }, env);
}

/** Signalement, avec la classe concernée quand le salon appartient à une classe. */
interface ReportDoc extends Report {
  classId: string | null;
}

const reports = new DocTable<ReportDoc>("reports");
const settings = new KvTable<GlobalStats>("settings");

const migrations: Migration[] = [
  {
    id: "001_init",
    sql: [
      `CREATE TABLE journal (
        id text PRIMARY KEY,
        at bigint NOT NULL,
        author text NOT NULL,
        tone text NOT NULL,
        action text NOT NULL,
        target text NOT NULL
      );
      CREATE INDEX journal_at ON journal (at DESC);`,
      docTableSql("reports"),
      kvTableSql("settings"),
    ].join("\n"),
  },
];

const AUDIT_LOCK = 41_005;

/** Ajout idempotent : un événement relivré par une boîte d'envoi n'est écrit qu'une fois. */
async function appendJournal(db: Queryable, event: JournalEvent): Promise<void> {
  await db.query("INSERT INTO journal (id, at, author, tone, action, target) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING", [
    event.id,
    event.at,
    event.author,
    event.tone,
    event.action,
    event.target,
  ]);
}

async function seedDemo(pool: Pool, now = Date.now()): Promise<boolean> {
  if ((await reports.count(pool)) > 0) return false;
  const s = createSeedState(now);
  await tx(pool, async (db) => {
    await reports.putMany(db, s.reports.map((r) => ({ ...r, classId: r.context.startsWith("Cycle 1") ? "c-cycle-1-2" : null })));
    for (const entry of s.journal) await appendJournal(db, entry);
    await settings.set(db, "global-stats", s.stats);
  });
  return true;
}

interface Ctx {
  principal: Principal;
  uow: UnitOfWork;
  classroom: InternalClient;
  requestId: string;
}

function sortedReports(rows: ReportDoc[]): Report[] {
  return [...rows].sort((a, b) => b.at - a.at).map(({ classId: _c, ...report }) => report);
}

const LABELS = { close: "Signalement classé", "warn-teacher": "Professeur averti", "reactions-only": "Salon limité aux réactions", "close-room": "Salon coupé" } as const;

type AuditEndpoints = "admin.moderation" | "admin.moderation.resolve" | "admin.stats" | "admin.journal";

const handlers: HandlerMap<typeof endpoints, AuditEndpoints, Ctx> = {
  async "admin.moderation"(_input, ctx) {
    return sortedReports(await ctx.uow.load(reports));
  },

  async "admin.moderation.resolve"({ reportId, action }, ctx) {
    const rows = await ctx.uow.load(reports);
    const report = rows.find((r) => r.id === reportId) ?? notFound("Signalement");
    if (report.status === "closed") throw new HttpError("conflict", "Signalement déjà traité");
    if (action === "reactions-only") report.roomMode = "reactions";
    if (action === "close-room") report.roomMode = "closed";
    if (action === "reactions-only" && report.classId) {
      await ctx.classroom.post(`/internal/classes/${encodeURIComponent(report.classId)}/chat-mode`, OkResultSchema, { mode: "reactions" }, ctx.requestId);
    }
    report.status = "closed";
    await appendJournal(ctx.uow.db, {
      id: `j-audit-${randomToken(9).toLowerCase().replace(/[^a-z0-9]/g, "0")}`,
      at: Date.now(),
      author: `${ctx.principal.firstName} ${ctx.principal.lastName}`,
      tone: z.enum(["mint", "peach", "pink", "sand", "lilac", "grey"]).catch("grey").parse(ctx.principal.tone),
      action: LABELS[action],
      target: report.title.slice(0, 300),
    });
    return sortedReports(rows);
  },

  async "admin.stats"(_input, ctx) {
    return (await settings.get(ctx.uow.db, "global-stats")) ?? notFound("Statistiques");
  },

  async "admin.journal"({ limit }, ctx) {
    const { rows } = await ctx.uow.db.query<JournalEntry>("SELECT id, at, author, tone, action, target FROM journal ORDER BY at DESC, id DESC LIMIT $1", [limit ?? 50]);
    return rows;
  },
};

function registerInternal(app: FastifyInstance, pool: Pool, token: string): void {
  void app.register(
    async (scope) => {
      guardInternal(scope, token);
      scope.post("/journal", async (request) => {
        const parsed = JournalEventSchema.safeParse(request.body);
        if (!parsed.success) throw new HttpError("validation", parsed.error.issues[0]?.message ?? "Événement invalide");
        await appendJournal(pool, parsed.data);
        return { ok: true };
      });
    },
    { prefix: "/internal" },
  );
}

export async function createAuditService(config: AuditConfig): Promise<ServiceHandle> {
  const pool = createPool(config.DATABASE_URL, "audit");
  await migrate(pool, migrations);
  if (config.SEED_DEMO) await seedDemo(pool);
  const app = createService({ name: "audit", logLevel: config.LOG_LEVEL, readiness: async () => void (await pool.query("SELECT 1")) });
  const classroom = new InternalClient(config.CLASSROOM_URL, config.INTERNAL_TOKEN, "classroom");
  registerEndpointsWith(
    app,
    new JwtVerifier(readPem(config.JWT_PUBLIC_KEY)),
    endpoints,
    handlers,
    uowRunner<Ctx>(pool, AUDIT_LOCK, ({ principal, request }, uow) => ({ principal, uow, classroom, requestId: request.id })),
  );
  registerInternal(app, pool, config.INTERNAL_TOKEN);
  return {
    app,
    close: async () => {
      await app.close();
      await pool.end();
    },
  };
}
