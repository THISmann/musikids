import pg from "pg";

/**
 * Accès PostgreSQL. Chaque service a sa propre base et son propre
 * utilisateur : aucun service ne lit les tables d'un autre.
 */
// Les horodatages sont stockés en millisecondes (bigint) : on les relit en nombres.
pg.types.setTypeParser(20, (value) => Number(value));

export type Pool = pg.Pool;
export type PoolClient = pg.PoolClient;
export type Queryable = pg.Pool | pg.PoolClient;

export function createPool(connectionString: string, applicationName: string, max = 10): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    max,
    application_name: applicationName,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    // Une requête bloquée ne doit pas immobiliser le service.
    statement_timeout: 10_000,
  });
  pool.on("error", () => undefined);
  return pool;
}

export interface Migration {
  id: string;
  sql: string;
}

/**
 * Migrations au démarrage, dans l'ordre, chacune dans sa transaction. Un
 * verrou consultatif évite que deux instances migrent en même temps.
 */
export async function migrate(pool: pg.Pool, migrations: readonly Migration[]): Promise<string[]> {
  const client = await pool.connect();
  const applied: string[] = [];
  try {
    await client.query("SELECT pg_advisory_lock(727272)");
    await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    const done = new Set((await client.query<{ id: string }>("SELECT id FROM schema_migrations")).rows.map((r) => r.id));
    for (const m of migrations) {
      if (done.has(m.id)) continue;
      await client.query("BEGIN");
      try {
        await client.query(m.sql);
        await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", [m.id]);
        await client.query("COMMIT");
        applied.push(m.id);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    await client.query("SELECT pg_advisory_unlock(727272)").catch(() => undefined);
    client.release();
  }
  return applied;
}

export async function tx<T>(pool: pg.Pool, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

const IDENT = /^[a-z_][a-z0-9_]{0,62}$/;

function ident(name: string): string {
  if (!IDENT.test(name)) throw new Error(`Identifiant SQL invalide : ${name}`);
  return name;
}

type KeyFn<T> = (row: T) => string | number | boolean | null;

/**
 * DDL d'une table de documents : `pos` garde l'ordre d'insertion (les
 * listes sortent dans l'ordre où les éléments ont été créés).
 */
export function docTableSql(name: string, keys: Record<string, string> = {}): string {
  const table = ident(name);
  const columns = Object.entries(keys).map(([column, type]) => `,\n  ${ident(column)} ${type}`);
  const indexes = Object.keys(keys).map((column) => `CREATE INDEX ${table}_${column} ON ${table} (${column});`);
  return [`CREATE TABLE ${table} (\n  id text PRIMARY KEY,\n  pos bigserial,\n  data jsonb NOT NULL${columns.join("")}\n);`, ...indexes].join("\n");
}

export function kvTableSql(name: string): string {
  return `CREATE TABLE ${ident(name)} (key text PRIMARY KEY, value jsonb NOT NULL);`;
}

/**
 * Table d'agrégats : une ligne par entité, le document complet en `jsonb`
 * (validé par les contrats zod en entrée et en sortie), plus quelques
 * colonnes indexées pour filtrer et contrôler la propriété (`teacher_id`…).
 * Les noms de tables et de colonnes viennent du code, jamais de l'entrée.
 */
export class DocTable<T extends { id: string }> {
  readonly name: string;
  private readonly keys: [string, KeyFn<T>][];

  constructor(name: string, keys: Record<string, KeyFn<T>> = {}) {
    this.name = ident(name);
    this.keys = Object.entries(keys).map(([column, fn]) => [ident(column), fn]);
  }

  async get(db: Queryable, id: string): Promise<T | undefined> {
    const res = await db.query<{ data: T }>(`SELECT data FROM ${this.name} WHERE id = $1`, [id]);
    return res.rows[0]?.data;
  }

  /** Lecture avec verrou de ligne, dans une transaction, avant modification. */
  async lock(client: pg.PoolClient, id: string): Promise<T | undefined> {
    const res = await client.query<{ data: T }>(`SELECT data FROM ${this.name} WHERE id = $1 FOR UPDATE`, [id]);
    return res.rows[0]?.data;
  }

  async list(db: Queryable, where: Record<string, string | number | boolean | null> = {}, orderBy = "pos"): Promise<T[]> {
    const entries = Object.entries(where);
    const known = new Set(this.keys.map(([c]) => c));
    const clauses = entries.map(([column, value], i) => {
      if (!known.has(column) && column !== "id") throw new Error(`Colonne non indexée : ${column}`);
      return value === null ? `${ident(column)} IS NULL` : `${ident(column)} = $${String(i + 1)}`;
    });
    const params = entries.map(([, v]) => v).filter((v) => v !== null);
    const sql = `SELECT data FROM ${this.name}${clauses.length ? ` WHERE ${clauses.join(" AND ")}` : ""} ORDER BY ${ident(orderBy)}`;
    const res = await db.query<{ data: T }>(sql, params);
    return res.rows.map((r) => r.data);
  }

  async listIn(db: Queryable, column: string, values: readonly string[]): Promise<T[]> {
    if (!values.length) return [];
    const res = await db.query<{ data: T }>(`SELECT data FROM ${this.name} WHERE ${ident(column)} = ANY($1::text[]) ORDER BY pos`, [values]);
    return res.rows.map((r) => r.data);
  }

  /** Lignes dont le tableau `data.<field>` contient `value` (index GIN conseillé). */
  async listByMember(db: Queryable, field: string, value: string): Promise<T[]> {
    if (!/^[a-zA-Z]{1,40}$/.test(field)) throw new Error(`Champ invalide : ${field}`);
    const res = await db.query<{ data: T }>(`SELECT data FROM ${this.name} WHERE data->'${field}' ? $1 ORDER BY pos`, [value]);
    return res.rows.map((r) => r.data);
  }

  async put(db: Queryable, row: T): Promise<void> {
    const columns = ["id", "data", ...this.keys.map(([c]) => c)];
    const values = [row.id, JSON.stringify(row), ...this.keys.map(([, fn]) => fn(row))];
    const placeholders = columns.map((_, i) => `$${String(i + 1)}`);
    const updates = columns.slice(1).map((c) => `${c} = EXCLUDED.${c}`);
    await db.query(`INSERT INTO ${this.name} (${columns.join(", ")}) VALUES (${placeholders.join(", ")}) ON CONFLICT (id) DO UPDATE SET ${updates.join(", ")}`, values);
  }

  async putMany(db: Queryable, rows: readonly T[]): Promise<void> {
    for (const row of rows) await this.put(db, row);
  }

  async delete(db: Queryable, id: string): Promise<void> {
    await db.query(`DELETE FROM ${this.name} WHERE id = $1`, [id]);
  }

  async count(db: Queryable): Promise<number> {
    const res = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${this.name}`);
    return res.rows[0]?.n ?? 0;
  }
}

/** Petite table clé-valeur `jsonb` (réglages, favoris…), mêmes garanties. */
export class KvTable<T> {
  readonly name: string;

  constructor(name: string) {
    this.name = ident(name);
  }

  async get(db: Queryable, key: string): Promise<T | undefined> {
    const res = await db.query<{ value: T }>(`SELECT value FROM ${this.name} WHERE key = $1`, [key]);
    return res.rows[0]?.value;
  }

  async getMany(db: Queryable, keys: readonly string[]): Promise<Map<string, T>> {
    if (!keys.length) return new Map();
    const res = await db.query<{ key: string; value: T }>(`SELECT key, value FROM ${this.name} WHERE key = ANY($1::text[])`, [keys]);
    return new Map(res.rows.map((r) => [r.key, r.value]));
  }

  async set(db: Queryable, key: string, value: T): Promise<void> {
    await db.query(`INSERT INTO ${this.name} (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [key, JSON.stringify(value)]);
  }
}
