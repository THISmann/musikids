import type { DocTable, Pool, PoolClient, Queryable } from "./db";
import { tx } from "./db";
import type { EndpointRunner, RunInfo } from "./endpoints";

interface Tracked {
  table: DocTable<{ id: string }>;
  rows: { id: string }[];
  snapshot: Map<string, string>;
}

/**
 * Unité de travail : on charge des agrégats, le code métier les modifie en
 * mémoire (ajouts dans le tableau, modifications d'objets, retraits), puis
 * `flush` n'écrit que ce qui a changé, dans la transaction en cours.
 *
 * Une même table chargée deux fois avec le même filtre renvoie le même
 * tableau : les modifications ne se perdent pas entre deux fonctions.
 */
export class UnitOfWork {
  private readonly tracked = new Map<string, Tracked>();
  readonly db: Queryable;

  constructor(db: Queryable) {
    this.db = db;
  }

  async load<T extends { id: string }>(table: DocTable<T>, where: Record<string, string | number | boolean | null> = {}): Promise<T[]> {
    const key = `${table.name}:${JSON.stringify(where)}`;
    const existing = this.tracked.get(key);
    if (existing) return existing.rows as T[];
    const rows = await table.list(this.db, where);
    this.tracked.set(key, {
      table: table as unknown as DocTable<{ id: string }>,
      rows,
      snapshot: new Map(rows.map((r) => [r.id, JSON.stringify(r)])),
    });
    return rows;
  }

  async loadIn<T extends { id: string }>(table: DocTable<T>, column: string, values: readonly string[]): Promise<T[]> {
    const key = `${table.name}:in:${column}:${[...values].sort().join(",")}`;
    const existing = this.tracked.get(key);
    if (existing) return existing.rows as T[];
    const rows = await table.listIn(this.db, column, values);
    this.tracked.set(key, {
      table: table as unknown as DocTable<{ id: string }>,
      rows,
      snapshot: new Map(rows.map((r) => [r.id, JSON.stringify(r)])),
    });
    return rows;
  }

  async loadByMember<T extends { id: string }>(table: DocTable<T>, field: string, value: string): Promise<T[]> {
    const key = `${table.name}:member:${field}:${value}`;
    const existing = this.tracked.get(key);
    if (existing) return existing.rows as T[];
    const rows = await table.listByMember(this.db, field, value);
    this.tracked.set(key, {
      table: table as unknown as DocTable<{ id: string }>,
      rows,
      snapshot: new Map(rows.map((r) => [r.id, JSON.stringify(r)])),
    });
    return rows;
  }

  /** Écrit les lignes nouvelles ou modifiées et supprime les lignes retirées. */
  async flush(): Promise<number> {
    let writes = 0;
    for (const t of this.tracked.values()) {
      const seen = new Set<string>();
      for (const row of t.rows) {
        seen.add(row.id);
        const json = JSON.stringify(row);
        if (t.snapshot.get(row.id) === json) continue;
        await t.table.put(this.db, row);
        t.snapshot.set(row.id, json);
        writes += 1;
      }
      for (const id of [...t.snapshot.keys()]) {
        if (seen.has(id)) continue;
        await t.table.delete(this.db, id);
        t.snapshot.delete(id);
        writes += 1;
      }
    }
    return writes;
  }
}

/**
 * Exécute un travail d'écriture : transaction, verrou consultatif du
 * service (les écritures d'un même service s'exécutent l'une après
 * l'autre, les lectures restent parallèles), puis écriture des changements.
 */
export async function writeWork<T>(pool: Pool, lockKey: number, work: (uow: UnitOfWork, client: PoolClient) => Promise<T>): Promise<T> {
  return tx(pool, async (client) => {
    await client.query("SELECT pg_advisory_xact_lock($1)", [lockKey]);
    const uow = new UnitOfWork(client);
    const result = await work(uow, client);
    await uow.flush();
    return result;
  });
}

/** Lecture seule : pas de transaction ni de verrou, rien n'est écrit. */
export async function readWork<T>(pool: Pool, work: (uow: UnitOfWork) => Promise<T>): Promise<T> {
  return work(new UnitOfWork(pool));
}

/**
 * Enveloppe des points d'accès d'un service à unité de travail : les GET
 * lisent sans verrou ; les autres méthodes (et les GET listés dans
 * `writeGets`, qui créent un élément à la première lecture) écrivent.
 */
export function uowRunner<Ctx>(pool: Pool, lockKey: number, makeCtx: (info: RunInfo, uow: UnitOfWork) => Ctx, writeGets: ReadonlySet<string> = new Set()): EndpointRunner<Ctx> {
  return (info, call) =>
    info.method === "GET" && !writeGets.has(info.name)
      ? readWork(pool, (uow) => call(makeCtx(info, uow)))
      : writeWork(pool, lockKey, (uow) => call(makeCtx(info, uow)));
}
