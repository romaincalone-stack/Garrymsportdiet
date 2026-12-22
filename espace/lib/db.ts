import "server-only";
import pg from "pg";

// Une seule connexion partagée par processus (y compris entre les rechargements à chaud en développement).
const g = globalThis as unknown as { __gmPool?: pg.Pool };
export const pool = g.__gmPool ?? new pg.Pool({ connectionString: process.env.DATABASE_URL ?? process.env.SCALINGO_POSTGRESQL_URL, max: 5, connectionTimeoutMillis: 5_000 });
// Une connexion au repos coupée par le serveur de base ne doit pas arrêter l'application : la suivante en ouvre une autre.
if (!g.__gmPool) pool.on("error", e => console.error("Connexion à la base perdue :", e.message));
if (process.env.NODE_ENV !== "production") g.__gmPool = pool;

export async function q<T extends pg.QueryResultRow = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await pool.query<T>(sql, params)).rows;
}

export async function one<T extends pg.QueryResultRow = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
  return (await pool.query<T>(sql, params)).rows[0] ?? null;
}

export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    const r = await fn(c);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
