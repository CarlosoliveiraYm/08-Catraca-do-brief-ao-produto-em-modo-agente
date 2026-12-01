// Helpers para testes de integração. Use em beforeEach para isolar dados entre testes.
import pg from "pg";

let pool: pg.Pool | undefined;

export function testPool(): pg.Pool {
  pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 40 });
  return pool;
}

/** Apaga ingressos, eventos e sessões; mantém os usuários da seed. */
export async function resetData(): Promise<void> {
  await testPool().query(
    "TRUNCATE tickets, events, sessions RESTART IDENTITY CASCADE; DELETE FROM users WHERE id NOT LIKE 'usr_%000001'",
  );
}

export async function closeTestPool(): Promise<void> {
  await pool?.end();
  pool = undefined;
}
