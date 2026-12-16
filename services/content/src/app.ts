import { endpoints } from "@musikids/contracts/staff/endpoints";
import { readPem } from "@musikids/service-kit/config";
import { createPool, migrate } from "@musikids/service-kit/db";
import { registerEndpointsWith } from "@musikids/service-kit/endpoints";
import { InternalClient } from "@musikids/service-kit/internal";
import { JwtVerifier } from "@musikids/service-kit/jwt";
import { startJournalRelay } from "@musikids/service-kit/outbox";
import { createService, type ServiceHandle } from "@musikids/service-kit/server";
import { uowRunner } from "@musikids/service-kit/uow";
import { adminHandlers, MATERIALIZING_GETS } from "./admin";
import { catalogHandlers } from "./catalog";
import type { ContentConfig } from "./config";
import type { Ctx } from "./context";
import { registerInternal, registerStudentContent } from "./internal";
import { seedDemo } from "./seed";
import { CONTENT_LOCK, ContentState, migrations } from "./state";

export async function createContentService(config: ContentConfig): Promise<ServiceHandle> {
  const pool = createPool(config.DATABASE_URL, "content");
  await migrate(pool, migrations);
  if (config.SEED_DEMO) await seedDemo(pool);

  const app = createService({ name: "content", logLevel: config.LOG_LEVEL, readiness: async () => void (await pool.query("SELECT 1")) });
  const verifier = new JwtVerifier(readPem(config.JWT_PUBLIC_KEY));
  const run = uowRunner<Ctx>(pool, CONTENT_LOCK, ({ principal }, uow) => ({ principal, s: new ContentState(uow), now: Date.now() }), MATERIALIZING_GETS);
  registerEndpointsWith(app, verifier, endpoints, { ...catalogHandlers, ...adminHandlers }, run);
  registerStudentContent(app, pool);
  registerInternal(app, pool, config.INTERNAL_TOKEN);

  const stopRelay = startJournalRelay(pool, new InternalClient(config.AUDIT_URL, config.INTERNAL_TOKEN, "audit"), "content", app.log);
  return {
    app,
    close: async () => {
      await stopRelay();
      await app.close();
      await pool.end();
    },
  };
}
