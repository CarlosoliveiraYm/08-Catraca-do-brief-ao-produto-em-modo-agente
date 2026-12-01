// Serviço de contas e sessões (F1.auth). Sem dependência do Next para ser testável direto nos gates.
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { getPool } from "@/lib/db";
import { newId } from "@/lib/ids";
import { normalizeEmail, type AuthErrorCode, type SignupInput } from "./validation";

export type Role = "organizer" | "participant";
export type User = { id: string; name: string; email: string; role: Role };

export const SESSION_TTL_DAYS = 7;
// Hash usado quando o e-mail não existe: mantém o tempo de resposta parecido (spec 2.2).
let dummyHash: string | undefined;
const getDummyHash = () => (dummyHash ??= bcrypt.hashSync("catraca-dummy-password", 10));

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Cadastra sempre como participante: não existe cadastro de organizador pelo produto (AC-F1-06). */
export async function registerParticipant(
  input: SignupInput,
): Promise<{ ok: true; user: User } | { ok: false; error: AuthErrorCode }> {
  const passwordHash = await bcrypt.hash(input.password, 10);
  const { rows } = await getPool().query<User>(
    `INSERT INTO users (id, name, email, password_hash, role)
     VALUES ($1, $2, $3, $4, 'participant')
     ON CONFLICT (email) DO NOTHING
     RETURNING id, name, email, role`,
    [newId("usr"), input.name, normalizeEmail(input.email), passwordHash],
  );
  return rows[0] ? { ok: true, user: rows[0] } : { ok: false, error: "email_taken" };
}

export async function authenticate(email: string, password: string): Promise<User | null> {
  const { rows } = await getPool().query<User & { password_hash: string }>(
    "SELECT id, name, email, role, password_hash FROM users WHERE email = $1",
    [normalizeEmail(email)],
  );
  const row = rows[0];
  const ok = await bcrypt.compare(password, row?.password_hash ?? getDummyHash());
  if (!row || !ok) return null;
  return { id: row.id, name: row.name, email: row.email, role: row.role };
}

/** Cria a sessão e devolve o token em claro (vai só para o cookie; o banco guarda o hash). */
export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  await getPool().query("INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, $3)", [
    hashToken(token),
    userId,
    expiresAt,
  ]);
  return { token, expiresAt };
}

export async function findUserBySessionToken(token: string | undefined | null): Promise<User | null> {
  if (!token) return null;
  const { rows } = await getPool().query<User>(
    `SELECT u.id, u.name, u.email, u.role
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

export async function deleteSession(token: string | undefined | null): Promise<void> {
  if (!token) return;
  await getPool().query("DELETE FROM sessions WHERE id = $1", [hashToken(token)]);
}
