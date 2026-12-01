import pg from "pg";

// Pool único por processo. Em dev o Next recarrega módulos; guardar no globalThis evita vazar conexões.
const globalForPool = globalThis as unknown as { __catracaPool?: pg.Pool };

export function getPool(): pg.Pool {
  if (!globalForPool.__catracaPool) {
    globalForPool.__catracaPool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      max: Number(process.env.DB_POOL_MAX ?? 20),
    });
  }
  return globalForPool.__catracaPool;
}

/** Executa `fn` numa transação; faz ROLLBACK em erro. Base dos locks de R07/R11 (INV-1). */
export async function withTransaction<T>(fn: (tx: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
