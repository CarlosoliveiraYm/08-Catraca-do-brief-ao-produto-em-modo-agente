import { z } from "zod";

/** Códigos de erro de conta e os textos exibidos na UI (spec F1, seção 2.3). */
export const AUTH_ERRORS = {
  invalid_name: "Informe seu nome",
  invalid_email: "E-mail inválido",
  weak_password: "A senha precisa ter pelo menos 8 caracteres",
  email_taken: "E-mail já cadastrado",
  invalid_credentials: "E-mail ou senha inválidos",
} as const;

export type AuthErrorCode = keyof typeof AUTH_ERRORS;

export function authErrorMessage(code: string | undefined | null): string | null {
  return code && code in AUTH_ERRORS ? AUTH_ERRORS[code as AuthErrorCode] : null;
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

const signupSchema = z.object({
  name: z.string().trim().min(1, "invalid_name").max(100, "invalid_name"),
  email: z.string().trim().toLowerCase().email("invalid_email"),
  password: z.string().min(8, "weak_password").max(200, "weak_password"),
});

export type SignupInput = z.infer<typeof signupSchema>;

/** Valida o cadastro. A ordem de checagem (nome, e-mail, senha) define qual erro aparece primeiro. */
export function parseSignup(
  raw: { name?: unknown; email?: unknown; password?: unknown },
): { ok: true; data: SignupInput } | { ok: false; error: AuthErrorCode } {
  const result = signupSchema.safeParse({
    name: typeof raw.name === "string" ? raw.name : "",
    email: typeof raw.email === "string" ? raw.email : "",
    password: typeof raw.password === "string" ? raw.password : "",
  });
  if (result.success) return { ok: true, data: result.data };
  const order: AuthErrorCode[] = ["invalid_name", "invalid_email", "weak_password"];
  const codes = new Set(result.error.issues.map((i) => i.message));
  return { ok: false, error: order.find((c) => codes.has(c)) ?? "invalid_name" };
}
