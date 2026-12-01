import { homeFor, safeNext } from "@/lib/auth/access";
import { seeOther, setSessionCookie } from "@/lib/auth/guards";
import { authenticate, createSession } from "@/lib/auth/service";

export async function POST(req: Request) {
  const form = await req.formData();
  const email = form.get("email");
  const password = form.get("password");
  const next = safeNext(form.get("next"));

  const user =
    typeof email === "string" && typeof password === "string" ? await authenticate(email, password) : null;

  if (!user) {
    const qs = new URLSearchParams({ error: "invalid_credentials" });
    if (next) qs.set("next", next);
    if (typeof email === "string") qs.set("email", email);
    return seeOther(`/login?${qs.toString()}`);
  }

  const { token } = await createSession(user.id);
  const res = seeOther(next ?? homeFor(user.role));
  setSessionCookie(res, token);
  return res;
}
