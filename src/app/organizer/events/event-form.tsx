// Formulário de evento (criação e edição). HTML puro: funciona sem JS e via curl.
type Values = { name?: string; startsAt?: string; venue?: string; capacity?: string; price?: string };

const field = { display: "block", width: "100%" } as const;

export function EventForm({ action, values, submitLabel }: { action: string; values: Values; submitLabel: string }) {
  return (
    <form method="post" action={action} style={{ display: "grid", gap: 8, maxWidth: 420 }}>
      <label>
        Nome
        <input name="name" defaultValue={values.name} required maxLength={200} style={field} />
      </label>
      <label>
        Data e hora de início
        <input name="startsAt" type="datetime-local" defaultValue={values.startsAt} required style={field} />
      </label>
      <label>
        Local
        <input name="venue" defaultValue={values.venue} required maxLength={200} style={field} />
      </label>
      <label>
        Lotação
        <input name="capacity" type="number" min={1} step={1} defaultValue={values.capacity} required style={field} />
      </label>
      <label>
        Preço (R$)
        <input name="price" inputMode="decimal" placeholder="100,00" defaultValue={values.price} required style={field} />
      </label>
      <button type="submit">{submitLabel}</button>
    </form>
  );
}
