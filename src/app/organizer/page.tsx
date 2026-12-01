import { redirect } from "next/navigation";
import { requireOrganizer } from "@/lib/auth/guards";

export default async function OrganizerIndex() {
  await requireOrganizer("/organizer");
  redirect("/organizer/events");
}
