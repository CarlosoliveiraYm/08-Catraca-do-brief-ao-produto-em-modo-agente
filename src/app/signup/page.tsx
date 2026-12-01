import Link from "next/link";
import { authErrorMessage } from "@/lib/auth/validation";

type Props = { searchParams: Promise<Record<string, string | undefined>> };

export default async function SignupPage({ searchParams }: Props) {
  const { error, name = "", email = "" } = await searchParams;
  const message = authErrorMessage(error);
  return (
    <section>
      <h1>Criar conta</h1>
      {message && (
        <p role="alert" style={{ color: "crimson" }}>
          {message}
        </p>
      )}
      <form method="post" action="/api/auth/signup" style={{ display: "grid", gap: 8, maxWidth: 360 }}>
        <label>
          Nome
          <input name="name" defaultValue={name} required maxLength={100} style={{ display: "block", width: "100%" }} />
        </label>
        <label>
          E-mail
          <input name="email" type="email" defaultValue={email} required style={{ display: "block", width: "100%" }} />
        </label>
        <label>
          Senha (mínimo 8 caracteres)
          <input name="password" type="password" required minLength={8} style={{ display: "block", width: "100%" }} />
        </label>
        <button type="submit">Criar conta</button>
      </form>
      <p>
        Já tem conta? <Link href="/login">Entrar</Link>
      </p>
    </section>
  );
}
