import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  authenticate,
  createSession,
  deleteSession,
  findUserBySessionToken,
  hashToken,
  registerParticipant,
} from "@/lib/auth/service";
import { getPool } from "@/lib/db";
import { closeTestPool, resetData, testPool } from "../helpers/db";

describe("serviço de contas e sessões (AC-F1-05, AC-F1-06)", () => {
  beforeEach(resetData);
  afterAll(async () => {
    await closeTestPool();
    await getPool().end();
  });

  const input = { name: "Bia", email: "bia@example.com", password: "segredo123" };

  it("cadastra sempre como participante, com e-mail em minúsculas e senha com hash", async () => {
    const r = await registerParticipant({ ...input, email: "Bia@Example.com".toLowerCase() });
    expect(r.ok).toBe(true);
    const { rows } = await testPool().query("SELECT role, email, password_hash FROM users WHERE email = $1", [
      "bia@example.com",
    ]);
    expect(rows[0].role).toBe("participant");
    expect(rows[0].password_hash).not.toContain("segredo123");
  });

  it("e-mail repetido devolve email_taken e não cria outra linha", async () => {
    await registerParticipant(input);
    expect(await registerParticipant(input)).toEqual({ ok: false, error: "email_taken" });
    const { rows } = await testPool().query("SELECT count(*)::int AS n FROM users WHERE email = $1", [input.email]);
    expect(rows[0].n).toBe(1);
  });

  it("authenticate aceita senha certa (com e-mail em qualquer caixa) e recusa errada ou inexistente", async () => {
    await registerParticipant(input);
    expect((await authenticate("  BIA@example.com ", "segredo123"))?.email).toBe("bia@example.com");
    expect(await authenticate("bia@example.com", "errada123")).toBeNull();
    expect(await authenticate("ninguem@example.com", "segredo123")).toBeNull();
  });

  it("organizadores da seed autenticam com a senha documentada", async () => {
    const u = await authenticate("organizador.a@catraca.dev", "catraca123");
    expect(u).toMatchObject({ role: "organizer", name: "Organizador A" });
  });

  it("sessão: o banco guarda só o hash; token encontra o usuário; logout invalida", async () => {
    const u = await authenticate("participante@catraca.dev", "catraca123");
    const { token } = await createSession(u!.id);
    const stored = await testPool().query("SELECT id FROM sessions");
    expect(stored.rows.map((r) => r.id)).toEqual([hashToken(token)]);
    expect(stored.rows[0].id).not.toBe(token);

    expect((await findUserBySessionToken(token))?.id).toBe(u!.id);
    await deleteSession(token);
    expect(await findUserBySessionToken(token)).toBeNull();
  });

  it("sessão expirada não autentica; token vazio ou desconhecido também não", async () => {
    const u = await authenticate("participante@catraca.dev", "catraca123");
    const { token } = await createSession(u!.id);
    await testPool().query("UPDATE sessions SET expires_at = now() - interval '1 second'");
    expect(await findUserBySessionToken(token)).toBeNull();
    expect(await findUserBySessionToken("")).toBeNull();
    expect(await findUserBySessionToken("desconhecido")).toBeNull();
  });
});
