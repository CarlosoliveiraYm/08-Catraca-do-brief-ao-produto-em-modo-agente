# Spec — F2 Eventos do organizador

- **PRD:** `docs/prd.md` → F2 (AC-F2-01 … AC-F2-09) e XC-F1-F2-01
- **Wave:** W2 (sequencial)
- **Consome:** `F1.schema` (tabelas `events` e `tickets`), `F1.auth` (`requireOrganizer`, `getCurrentUser`), `F1.ui` (layout)
- **Provê:** `F2.events`, `F2.seats`, `F2.catalog`, `F2.ownership`, `F2.page`

## 1. Escopo
O organizador cria, edita e publica os próprios eventos e opera cada um numa página de gestão com
endereço próprio. Esta feature também entrega os **blocos de domínio** que as próximas consomem:
o lock e a contagem de vagas (a fonte única de R05), o catálogo de eventos à venda e a posse do
evento (R13).

Ficam fora: compra e vitrine (F3), API (F4), check-in (F5), painel (F7) e cancelamento (F6). Para
essas, a página de gestão só **reserva seções**.

## 2. Decisões técnicas

### 2.1 Módulos (`src/lib/events/`)
| Arquivo | Conteúdo | Usado por |
|---|---|---|
| `types.ts` | `EventRow { id, organizerId, name, startsAt: Date, venue, capacity, priceCents, status }` e `EventStatus` | todos |
| `validation.ts` | `parseEventForm(raw, now)` → dados ou código de erro; `parsePriceToCents`; `parseLocalDateTime` | F2 |
| `seats.ts` | `lockEvent(tx, id)` (`SELECT … FOR UPDATE`), `occupiedSeats(db, id)`, `availableSeats(event, occupied)` | F2, F3, F6 |
| `service.ts` | `createEvent`, `updateEvent`, `publishEvent`, `listOrganizerEvents`, `findOwnedEvent` | F2, F5–F7 |
| `catalog.ts` | `listEventsOnSale()` e `getEventOnSale(id)`, os dois com `availableSeats` | F3, F4 |
| `page-guards.ts` | `getOwnedEventOr404(user, id)`, que chama `notFound()` | páginas de F2, F5–F7 |

`src/lib/format.ts`: `formatDateTime`, `toLocalInputValue` e `formatBRL`. Este último usa um
**espaço comum**, como em `R$ 350,00`, porque o `Intl` usa NBSP, e isso quebraria comparações de
texto nos contratos e no Fluxo do avaliador.

### 2.2 Regras (R01, R02, R03, R05)
- **R01.** Todos os campos são obrigatórios:
  - nome e local: 1–200 caracteres após trim;
  - lotação: inteiro ≥ 1 (até 100 000);
  - preço em reais: aceita `100`, `100,5`, `100,50` e `100.50`, convertido para centavos e > 0;
  - data de início: precisa ser maior que `now()` **ao criar e ao editar**.
- **Fuso.** O campo `datetime-local` (`AAAA-MM-DDTHH:mm`) é interpretado em `America/Sao_Paulo` (offset fixo `-03:00`, sem horário de verão desde 2019). A exibição usa o mesmo fuso.
- **R02.** `createEvent` grava `status='draft'`. `publishEvent` muda de `draft` para `published` (`published_at = now()`). Publicar um evento já publicado não faz nada e não dá erro.
- **R03 e INV-1.** `updateEvent` roda numa transação:
  1. `lockEvent` trava a linha do evento;
  2. se o evento estiver `cancelled`, responde `event_cancelled`;
  3. conta `occupiedSeats` (pendentes + confirmados);
  4. se a nova lotação for menor que as ocupadas, responde `capacity_below_occupied`;
  5. senão, faz o `UPDATE`.

  Como a F3 vai criar ingressos travando a **mesma** linha, uma redução de lotação e uma compra simultâneas são serializadas.
- **Mudança de preço (R03).** Altera só `events.price_cents`. Os ingressos guardam o próprio `price_cents` (INV-3), então as compras anteriores não mudam.
- **R05.** `availableSeats(event, occupied)` = `0` se `status='cancelled'`, senão `max(0, capacity − occupied)`. `occupiedSeats` conta só `pending` e `confirmed`.
- **Catálogo (R02).** `listEventsOnSale()` traz só `status='published'`, em ordem de `starts_at`, com a contagem de ocupadas feita numa única query agregada.
- **Cancelado.** `updateEvent` e `publishEvent` rejeitam evento `cancelled` (`event_cancelled`). Isso prepara a F6, mas a ação de cancelar não é desta feature.

### 2.3 Rotas
As páginas são Server Components com `<form method="post">`. Os handlers respondem `303`.

| Rota | Tipo | Comportamento |
|---|---|---|
| `GET /organizer/events` | página | guard; tabela com **só os eventos do organizador logado**: nome (link para a gestão), data, status (Rascunho, Publicado ou Cancelado) e lotação. Tem o link **Novo evento**. |
| `GET /organizer/events/new` | página | guard; formulário com nome, data e hora de início, local, lotação e preço (R$) |
| `POST /api/organizer/events` | handler | sucesso: `303 → /organizer/events/{id}?ok=created`. Erro: `303 → /organizer/events/new?error=<código>&<campos>` |
| `GET /organizer/events/{id}` | página | guard e posse (404 se não for do organizador). Mostra os dados, o status, as vagas ocupadas, o formulário de edição (só se não estiver cancelado), o botão **Publicar** (só em rascunho) e as seções reservadas `#checkin`, `#painel` e `#cancelamento` |
| `POST /api/organizer/events/{id}` | handler | edição. Sucesso: `303 → …/{id}?ok=updated`. Erro: `303 → …/{id}?error=<código>` |
| `POST /api/organizer/events/{id}/publish` | handler | sucesso: `303 → …/{id}?ok=published` |

**Guard dos handlers.** `authorizeOrganizerRequest()`, novo, em `src/lib/auth/guards.ts`:
- visitante: `303 → /login`;
- participante: `404`;
- evento de outro organizador: `404`, com corpo `Not Found`, sem nenhum dado.

### 2.4 Mensagens (código → texto)
| Código | Texto |
|---|---|
| `invalid_name` | Informe o nome do evento |
| `invalid_venue` | Informe o local do evento |
| `invalid_starts_at` | Informe uma data e hora de início válidas |
| `past_starts_at` | A data de início precisa estar no futuro |
| `invalid_capacity` | A lotação precisa ser um número inteiro maior ou igual a 1 |
| `invalid_price` | O preço precisa ser maior que zero |
| `capacity_below_occupied` | A lotação não pode ser menor que as vagas ocupadas (N), onde N é recalculado na página |
| `event_cancelled` | Este evento está cancelado e não pode ser editado nem publicado |
| `ok=created` / `ok=updated` / `ok=published` | Evento criado / Evento atualizado / Evento publicado |

### 2.5 Página de gestão: contrato com F5, F6 e F7
- Endereço: `/organizer/events/{id}` (R04).
- Seções vazias com `id` fixo e um título, que as features seguintes **substituem**, sem mudar o restante da página:
  - `<section id="checkin"><h2>Check-in</h2>…</section>` (F5)
  - `<section id="painel"><h2>Painel</h2>…</section>` (F7)
  - `<section id="cancelamento"><h2>Cancelamento</h2>…</section>` (F6)
- Cada seção é um componente próprio em `src/app/organizer/events/[id]/sections/*.tsx`, o que reduz os conflitos de merge na wave paralela.

## 3. Riscos
- Há uma corrida entre a redução de lotação e uma compra. Ela fica resolvida pelo lock compartilhado, e a prova completa vem na F3 (XC-F2-F3-02).
- Fuso: se o avaliador usar outro fuso no navegador, o horário exibido continua em `-03:00`. O brief deixa o fuso livre.

## 4. Alteração pós-entrega
O texto do erro `event_cancelled` era "Evento cancelado não pode ser editado nem publicado" e passou a
ser "Este evento está cancelado e não pode ser editado nem publicado". O texto antigo **contém** a
mensagem de check-in da R10 ("Evento cancelado"). Com isso, um endereço `?error=event_cancelled`
fazia a página de gestão conter essa mensagem sem nenhuma tentativa de check-in, o que viola o
AC-F5-08 (ver `docs/features/F5-check-in/reports/2026-12-01-1651-d0a74a4.md`). Agora as mensagens da
interface fora do check-in não podem conter nenhuma das cinco mensagens da R10. Um teste de guarda
nos gates verifica isso.
