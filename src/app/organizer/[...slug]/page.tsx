import { notFound } from "next/navigation";
import { requireOrganizer } from "@/lib/auth/guards";

type Props = { params: Promise<{ slug: string[] }> };

// Qualquer subcaminho de /organizer sem página própria: aplica o guard (R13) e responde 404.
// Rotas específicas (ex.: /organizer/events/[id] da F2) têm precedência sobre este catch-all.
export default async function OrganizerCatchAll({ params }: Props) {
  const { slug } = await params;
  await requireOrganizer(`/organizer/${slug.map(encodeURIComponent).join("/")}`);
  notFound();
}
