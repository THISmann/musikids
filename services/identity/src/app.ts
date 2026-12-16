import cookie from "@fastify/cookie";
import { RateLimiter } from "@musikids/security/rateLimiter";
import { PgAttemptStore } from "@musikids/service-kit/attempts";
import { readPem } from "@musikids/service-kit/config";
import { createPool, migrate } from "@musikids/service-kit/db";
import { InternalClient } from "@musikids/service-kit/internal";
import { JwtSigner, JwtVerifier } from "@musikids/service-kit/jwt";
import { startJournalRelay } from "@musikids/service-kit/outbox";
import { createService, type ServiceHandle } from "@musikids/service-kit/server";
import { registerAccountEndpoints, registerSessionRoutes } from "./account";
import type { IdentityConfig } from "./config";
import type { IdentityDeps } from "./context";
import { SecretBox } from "./crypto";
import { registerInternal } from "./internal";
import { migrations } from "./migrations";
import { parseDemoTotp, seedDemo, seedTestAccounts } from "./seed";
import { Sessions } from "./sessions";
import { registerStaffAuth } from "./staffAuth";
import { registerStudentAuth } from "./studentAuth";
import { registerTeacherEndpoints } from "./teachers";

export async function createIdentityService(config: IdentityConfig): Promise<ServiceHandle> {
  const pool = createPool(config.DATABASE_URL, "identity");
  await migrate(pool, migrations);
  const box = new SecretBox(config.TOTP_ENCRYPTION_KEY);
  if (config.SEED_DEMO) {
    await seedDemo(pool, box, parseDemoTotp(config.DEMO_TOTP_SECRETS));
    await seedTestAccounts(pool);
  }

  const app = createService({ name: "identity", logLevel: config.LOG_LEVEL, readiness: async () => void (await pool.query("SELECT 1")) });
  await app.register(cookie);

  const store = new PgAttemptStore(pool);
  const deps: IdentityDeps = {
    pool,
    config,
    box,
    verifier: new JwtVerifier(readPem(config.JWT_PUBLIC_KEY)),
    sessions: new Sessions(pool, new JwtSigner(readPem(config.JWT_PRIVATE_KEY)), {
      staffOrigins: config.STAFF_ORIGINS,
      studentOrigins: config.STUDENT_ORIGINS,
      cookieSecure: config.COOKIE_SECURE,
      accessTtlS: config.ACCESS_TTL_S,
    }),
    classroom: new InternalClient(config.CLASSROOM_URL, config.INTERNAL_TOKEN, "classroom"),
    limiters: {
      staffLogin: new RateLimiter(store, 5, 15 * 60_000),
      reset: new RateLimiter(store, 5, 15 * 60_000),
      studentLogin: new RateLimiter(store, 5, 5 * 60_000),
      lookup: new RateLimiter(store, 20, 10 * 60_000),
      parentHelp: new RateLimiter(store, 5, 60 * 60_000),
      twoFactor: new RateLimiter(store, 10, 15 * 60_000),
      password: new RateLimiter(store, 5, 15 * 60_000),
      staffIp: new RateLimiter(store, 20, 15 * 60_000),
      studentIp: new RateLimiter(store, 40, 10 * 60_000),
    },
  };

  registerStaffAuth(app, deps);
  registerStudentAuth(app, deps);
  registerSessionRoutes(app, deps);
  registerAccountEndpoints(app, deps);
  registerTeacherEndpoints(app, deps);
  registerInternal(app, deps);

  const stopRelay = startJournalRelay(pool, new InternalClient(config.AUDIT_URL, config.INTERNAL_TOKEN, "audit"), "identity", app.log);

  return {
    app,
    close: async () => {
      await stopRelay();
      await app.close();
      await pool.end();
    },
  };
}
