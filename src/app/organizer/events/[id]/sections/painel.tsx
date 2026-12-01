import { getDashboard } from "@/lib/dashboard/service";
import type { EventRow } from "@/lib/events/types";
import { formatBRL } from "@/lib/format";

// Painel (F7 / R12). Renderizado só dentro da página de gestão, depois do guard de posse (R13).
// Cada número é UMA string (regra do AGENTS.md), para não virar "Rótulo: <!-- -->N" no HTML.
export async function PainelSection({ event }: { event: EventRow }) {
  const d = await getDashboard(event);
  const items: [string, string][] = [
    ["confirmed", `Confirmados: ${d.confirmed}`],
    ["pending", `Pendentes: ${d.pending}`],
    ["checkins", `Check-ins: ${d.checkins}`],
    ["available", `Vagas disponíveis: ${d.available}`],
    ["revenue", `Receita: ${formatBRL(d.revenueCents)}`],
    ["refunded", `Estornados: ${d.refunded}`],
  ];
  return (
    <section id="painel">
      <h2>Painel</h2>
      <ul>
        {items.map(([metric, text]) => (
          <li key={metric} data-metric={metric}>
            {text}
          </li>
        ))}
      </ul>
    </section>
  );
}
