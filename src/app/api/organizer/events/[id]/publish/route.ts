import { authorizeOrganizerRequest, notFoundResponse, seeOther } from "@/lib/auth/guards";
import { publishEvent } from "@/lib/events/service";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_req: Request, { params }: Ctx) {
  const auth = await authorizeOrganizerRequest();
  if ("response" in auth) return auth.response;
  const { id } = await params;

  const result = await publishEvent(auth.user.id, id);
  if (!result) return notFoundResponse(); // inexistente ou de outro organizador (R13)
  const page = `/organizer/events/${encodeURIComponent(id)}`;
  return seeOther(result.ok ? `${page}?ok=published` : `${page}?error=${result.error}`);
}
