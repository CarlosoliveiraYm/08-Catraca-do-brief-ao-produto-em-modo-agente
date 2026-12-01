import Link from "next/link";
import { safeNext } from "@/lib/auth/access";
import { authErrorMessage } from "@/lib/auth/validation";

type Props = { searchParams: Promise<Record<string, string | undefined>> };

export default async function LoginPage({ searchParams }: Props) {
  const { error, email = "", next } = await searchParams;
  const message = authErrorMessage(error);
  const safe = safeNext(next);
  return (
    <section>
      <h1>Entrar</h1>
      {message && (
        <p role="alert" style={{ color: "crimson" }}>
          {message}
        </p>
      )}
      <form method="post" action="/api/auth/login" style={{ display: "grid", gap: 8, maxWidth: 360 }}>
        {safe && <input type="hidden" name="next" value={safe} />}
        <label>
          E-mail
          <input name="email" type="email" defaultValue={email} required style={{ display: "block", width: "100%" }} />
        </label>
        <label>
          Senha
          <input name="password" type="password" required style={{ display: "block", width: "100%" }} />
        </label>
        <button type="submit">Entrar</button>
      </form>
      <p>
        Não tem conta? <Link href="/signup">Criar conta</Link>
      </p>
    </section>
  );
}
