import type { FastifyBaseLogger } from "fastify";
import { z } from "zod";
import type { Principal } from "./auth";
import { tx, type Pool, type Queryable } from "./db";
import type { InternalClient } from "./internal";

/**
 * Boîte d'envoi transactionnelle (« outbox »). Un service écrit l'événement
 * dans la même transaction que la modification métier ; un relais le livre
 * ensuite au destinataire (journal d'audit), avec reprises et délai
 * croissant. Aucun événement n'est perdu si le destinataire est en panne,
 * et aucun n'est émis pour une modification annulée.
 */
export const OUTBOX_SQL = `
CREATE TABLE outbox (
  id bigserial PRIMARY KEY,
  topic text NOT NULL,
  payload jsonb NOT NULL,
  created_at bigint NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  next_attempt_at bigint NOT NULL,
  delivered_at bigint,
  last_error text
);
CREATE INDEX outbox_pending ON outbox (next_attempt_at) WHERE delivered_at IS NULL;
`;

export async function enqueue(db: Queryable, topic: string, payload: object, now = Date.now()): Promise<void> {
  await db.query("INSERT INTO outbox (topic, payload, created_at, next_attempt_at) VALUES ($1, $2, $3, $3)", [topic, JSON.stringify(payload), now]);
}

export interface OutboxMessage {
  id: number;
  topic: string;
  payload: Record<string, unknown>;
}

export interface RelayOptions {
  intervalMs?: number;
  batch?: number;
}

export function startOutboxRelay(pool: Pool, deliver: (message: OutboxMessage) => Promise<void>, log: FastifyBaseLogger, options: RelayOptions = {}): () => Promise<void> {
  const intervalMs = options.intervalMs ?? 1_000;
  const batch = options.batch ?? 20;
  let stopped = false;
  let running: Promise<void> = Promise.resolve();

  const pass = async () => {
    await tx(pool, async (client) => {
      const now = Date.now();
      const { rows } = await client.query<OutboxMessage & { attempts: number }>(
        "SELECT id, topic, payload, attempts FROM outbox WHERE delivered_at IS NULL AND next_attempt_at <= $1 ORDER BY id LIMIT $2 FOR UPDATE SKIP LOCKED",
        [now, batch],
      );
      for (const row of rows) {
        try {
          await deliver(row);
          await client.query("UPDATE outbox SET delivered_at = $2, attempts = attempts + 1 WHERE id = $1", [row.id, Date.now()]);
        } catch (error) {
          const delay = Math.min(60_000, 1_000 * 2 ** row.attempts);
          await client.query("UPDATE outbox SET attempts = attempts + 1, next_attempt_at = $2, last_error = $3 WHERE id = $1", [
            row.id,
            Date.now() + delay,
            (error instanceof Error ? error.message : String(error)).slice(0, 300),
          ]);
          log.warn({ outboxId: row.id, attempts: row.attempts + 1 }, "livraison différée");
        }
      }
    });
  };

  const timer = setInterval(() => {
    if (stopped) return;
    running = running.then(pass).catch((error: unknown) => log.warn({ err: error }, "relais outbox en échec"));
  }, intervalMs);

  return async () => {
    stopped = true;
    clearInterval(timer);
    await running;
  };
}

/** Événement « journal » (écran 12.4) émis par un service vers `audit`. */
export interface JournalEvent {
  at: number;
  author: string;
  tone: string;
  action: string;
  target: string;
}

/** Ajoute une entrée au journal d'audit, dans la transaction de la modification. */
export async function journal(db: Queryable, principal: Pick<Principal, "firstName" | "lastName" | "tone">, action: string, target: string): Promise<void> {
  const event: JournalEvent = { at: Date.now(), author: `${principal.firstName} ${principal.lastName}`, tone: principal.tone, action, target };
  await enqueue(db, "journal", event);
}

/**
 * Relais du journal vers `audit`. L'identifiant d'événement est dérivé de
 * celui de la boîte d'envoi : une livraison répétée est ignorée par `audit`.
 */
export function startJournalRelay(pool: Pool, audit: InternalClient, service: string, log: FastifyBaseLogger, options?: RelayOptions): () => Promise<void> {
  return startOutboxRelay(
    pool,
    async (message) => {
      await audit.post("/internal/journal", z.object({ ok: z.literal(true) }), { ...message.payload, id: `j-${service}-${String(message.id)}` });
    },
    log,
    options,
  );
}
