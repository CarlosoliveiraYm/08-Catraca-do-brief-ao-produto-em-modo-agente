import { seeOther, setSessionCookie } from "@/lib/auth/guards";
import { createSession, registerParticipant } from "@/lib/auth/service";
import { parseSignup } from "@/lib/auth/validation";
import { readForm } from "@/lib/http/form";

export async function POST(req: Request) {
  const form = await readForm(req);
  const raw = { name: form.get("name"), email: form.get("email"), password: form.get("password") };
  // Campos extras (ex.: role=organizer) são ignorados: só existe cadastro de participante.
  const parsed = parseSignup(raw);

  const back = (error: string) => {
    const qs = new URLSearchParams({ error });
    if (typeof raw.name === "string") qs.set("name", raw.name);
    if (typeof raw.email === "string") qs.set("email", raw.email);
    return seeOther(`/signup?${qs.toString()}`);
  };

  if (!parsed.ok) return back(parsed.error);
  const result = await registerParticipant(parsed.data);
  if (!result.ok) return back(result.error);

  const { token } = await createSession(result.user.id);
  const res = seeOther("/");
  setSessionCookie(res, token);
  return res;
}
