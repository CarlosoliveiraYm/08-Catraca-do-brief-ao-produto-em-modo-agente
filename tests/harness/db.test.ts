import { afterAll, beforeEach, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { migrate } from "../../db/migrate.mjs";
import { seed, SEED_PASSWORD, SEED_USERS } from "../../db/seed.mjs";
import { closeTestPool, resetData, testPool } from "../helpers/db";

describe("harness: migrations e seed", () => {
  beforeEach(resetData);
  afterAll(closeTestPool);

  it("reaplicar migrations não faz nada nem falha (subida repetida)", async () => {
    const applied = await migrate(testPool());
    expect(applied).toEqual([]);
  });

  it("seed é idempotente: rodar duas vezes mantém exatamente os 3 usuários", async () => {
    await seed(testPool());
    await seed(testPool());
    const { rows } = await testPool().query(
      "SELECT email, role FROM users WHERE email = ANY($1) ORDER BY email",
      [SEED_USERS.map((u) => u.email)],
    );
    expect(rows).toEqual([
      { email: "organizador.a@catraca.dev", role: "organizer" },
      { email: "organizador.b@catraca.dev", role: "organizer" },
      { email: "participante@catraca.dev", role: "participant" },
    ]);
  });

  it("senha da seed confere com o hash gravado", async () => {
    const { rows } = await testPool().query("SELECT password_hash FROM users WHERE email = $1", [
      "organizador.a@catraca.dev",
    ]);
    expect(await bcrypt.compare(SEED_PASSWORD, rows[0].password_hash)).toBe(true);
  });

  it("schema rejeita lotação < 1 e preço <= 0 (R01 no banco)", async () => {
    const insert = (capacity: number, price: number) =>
      testPool().query(
        `INSERT INTO events (id, organizer_id, name, starts_at, venue, capacity, price_cents)
         VALUES ($1, 'usr_orga000001', 'X', now() + interval '1 day', 'Bar', $2, $3)`,
        [`evt_t${capacity}_${price}`, capacity, price],
      );
    await expect(insert(0, 1000)).rejects.toThrow(/check/i);
    await expect(insert(1, 0)).rejects.toThrow(/check/i);
    await expect(insert(1, 1000)).resolves.toBeDefined();
  });
});
