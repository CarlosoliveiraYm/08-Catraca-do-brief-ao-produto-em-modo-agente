// Seed idempotente (F1.seed): cria/atualiza dois organizadores e um participante.
// Roda a cada subida; pode rodar quantas vezes quiser sem erro e sem duplicar.
// As credenciais abaixo estão documentadas no README e no AGENTS.md.
import { pathToFileURL } from "node:url";
import bcrypt from "bcryptjs";
import pg from "pg";

export const SEED_PASSWORD = "catraca123";

export const SEED_USERS = [
  { id: "usr_orga000001", name: "Organizador A", email: "organizador.a@catraca.dev", role: "organizer" },
  { id: "usr_orgb000001", name: "Organizador B", email: "organizador.b@catraca.dev", role: "organizer" },
  { id: "usr_part000001", name: "Participante Seed", email: "participante@catraca.dev", role: "participant" },
];

/** @param {pg.Pool} pool */
export async function seed(pool) {
  const hash = await bcrypt.hash(SEED_PASSWORD, 10);
  for (const u of SEED_USERS) {
    await pool.query(
      `INSERT INTO users (id, name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (email) DO UPDATE
         SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash, role = EXCLUDED.role`,
      [u.id, u.name, u.email, hash, u.role],
    );
  }
  return SEED_USERS.length;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  seed(pool)
    .then((n) => console.log(`[seed] ${n} usuários garantidos`))
    .catch((err) => {
      console.error("[seed]", err.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
