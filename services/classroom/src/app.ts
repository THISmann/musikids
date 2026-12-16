import multipart from "@fastify/multipart";
import { endpoints } from "@musikids/contracts/staff/endpoints";
import { RateLimiter } from "@musikids/security/rateLimiter";
import { PgAttemptStore } from "@musikids/service-kit/attempts";
import { readPem } from "@musikids/service-kit/config";
import { createPool, migrate } from "@musikids/service-kit/db";
import { registerEndpointsWith } from "@musikids/service-kit/endpoints";
import { InternalClient } from "@musikids/service-kit/internal";
import { JwtVerifier } from "@musikids/service-kit/jwt";
import { startJournalRelay } from "@musikids/service-kit/outbox";
import { createService, type ServiceHandle } from "@musikids/service-kit/server";
import { uowRunner } from "@musikids/service-kit/uow";
import { classHandlers } from "./classes";
import type { ClassroomConfig } from "./config";
import { People, type ClassroomDeps, type Ctx } from "./context";
import { homeworkHandlers, MATERIALIZING_GETS } from "./homework";
import { registerInternal } from "./internal";
import { registerArrangementRoutes } from "./arrangements";
import { registerOrchestraRoutes } from "./orchestra";
import { registerPracticeRoutes } from "./practice";
import { quizHandlers } from "./quiz";
import { seedDemo, seedTestClass } from "./seed";
import { CLASSROOM_LOCK, ClassroomState, migrations } from "./state";
import { registerStudentRoutes } from "./student";

export async function createClassroomService(config: ClassroomConfig): Promise<ServiceHandle> {
  const pool = createPool(config.DATABASE_URL, "classroom");
  await migrate(pool, migrations);
  if (config.SEED_DEMO) {
    await seedDemo(pool);
    await seedTestClass(pool);
  }

  const app = createService({ name: "classroom", logLevel: config.LOG_LEVEL, readiness: async () => void (await pool.query("SELECT 1")) });
  await app.register(multipart, { limits: { fileSize: config.MAX_RECORDING_BYTES, files: 1, fields: 1, parts: 2 } });

  const deps: ClassroomDeps = {
    pool,
    config,
    identity: new InternalClient(config.IDENTITY_URL, config.INTERNAL_TOKEN, "identity"),
    content: new InternalClient(config.CONTENT_URL, config.INTERNAL_TOKEN, "content"),
    progress: new InternalClient(config.PROGRESS_URL, config.INTERNAL_TOKEN, "progress"),
    lookupLimiter: new RateLimiter(new PgAttemptStore(pool), 20, 10 * 60_000),
  };
  const verifier = new JwtVerifier(readPem(config.JWT_PUBLIC_KEY));
  const run = uowRunner<Ctx>(
    pool,
    CLASSROOM_LOCK,
    ({ principal, request }, uow) => {
      const s = new ClassroomState(uow);
      return { principal, s, people: new People(deps, s, request.id), deps, now: Date.now(), requestId: request.id };
    },
    MATERIALIZING_GETS,
  );
  registerEndpointsWith(app, verifier, endpoints, { ...classHandlers, ...homeworkHandlers, ...quizHandlers }, run);
  registerStudentRoutes(app, deps, verifier);
  registerOrchestraRoutes(app, deps, verifier);
  registerArrangementRoutes(app, deps, verifier);
  registerPracticeRoutes(app, deps, verifier);
  registerInternal(app, deps);

  const stopRelay = startJournalRelay(pool, new InternalClient(config.AUDIT_URL, config.INTERNAL_TOKEN, "audit"), "classroom", app.log);
  return {
    app,
    close: async () => {
      await stopRelay();
      await app.close();
      await pool.end();
    },
  };
}
