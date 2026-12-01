// Roda uma vez antes da suíte: aplica as migrations no banco de teste e carrega a seed.
import pg from "pg";
import { migrate } from "../db/migrate.mjs";
import { seed } from "../db/seed.mjs";

export default async function setup() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL não definida: rode os testes via ./scripts/gates.sh");
  }
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await migrate(pool);
    await seed(pool);
  } finally {
    await pool.end();
  }
}
