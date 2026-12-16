import type { AttemptState, AttemptStore } from "@musikids/security/rateLimiter";
import type { Queryable } from "./db";

/**
 * Compteurs d'échecs du `RateLimiter` partagé, persistés en base : le
 * blocage survit à un redémarrage et vaut pour toutes les instances.
 */
export const ATTEMPTS_SQL = `
CREATE TABLE attempts (
  key text PRIMARY KEY,
  failures int NOT NULL,
  locked_until bigint NOT NULL,
  updated_at bigint NOT NULL
);
`;

export class PgAttemptStore implements AttemptStore {
  private readonly db: Queryable;

  constructor(db: Queryable) {
    this.db = db;
  }

  async get(key: string): Promise<AttemptState | undefined> {
    const res = await this.db.query<{ failures: number; locked_until: number; updated_at: number }>(
      "SELECT failures, locked_until, updated_at FROM attempts WHERE key = $1",
      [key],
    );
    const row = res.rows[0];
    return row ? { failures: row.failures, lockedUntil: row.locked_until, updatedAt: row.updated_at } : undefined;
  }

  async set(key: string, state: AttemptState): Promise<void> {
    await this.db.query(
      "INSERT INTO attempts (key, failures, locked_until, updated_at) VALUES ($1, $2, $3, $4) ON CONFLICT (key) DO UPDATE SET failures = EXCLUDED.failures, locked_until = EXCLUDED.locked_until, updated_at = EXCLUDED.updated_at",
      [key, state.failures, state.lockedUntil, state.updatedAt ?? Date.now()],
    );
  }

  async delete(key: string): Promise<void> {
    await this.db.query("DELETE FROM attempts WHERE key = $1", [key]);
  }
}
