import { clearSessionCookie, getSessionToken, seeOther } from "@/lib/auth/guards";
import { deleteSession } from "@/lib/auth/service";

export async function POST() {
  await deleteSession(await getSessionToken());
  const res = seeOther("/");
  clearSessionCookie(res);
  return res;
}
