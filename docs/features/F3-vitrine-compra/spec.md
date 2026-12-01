# Spec — F3 Vitrine, compra e gateway

- **PRD:** `docs/prd.md` → F3 (AC-F3-01 … AC-F3-11), XC-F1-F3-01, XC-F2-F3-01, XC-F2-F3-02 e XC-F2-F3-03
- **Wave:** W3 (sequencial)
- **Consome:** `F1.schema`, `F1.auth` (`requireParticipant`, `getCurrentUser`), `F2.seats` (`lockEvent`, `occupiedSeats`, `availableSeats`), `F2.catalog` (`listEventsOnSale`, `getEventOnSale`)
- **Provê:** `F3.purchase`, `F3.gateway`, `F3.tickets`, `F3.ui`

## 1. Escopo
Vitrine pública, página do evento com compra, o serviço **único** de compra (vitrine e, na F4, a
API), o gateway simulado com resposta assíncrona e "Meus ingressos". Ficam fora: a API de parceiros
(F4), o check-in (F5), o painel (F7) e o cancelamento (F6).

## 2. Decisões técnicas

### 2.1 Serviço de compra: `purchaseTicket` (`src/lib/tickets/purchase.ts`)
```ts
purchaseTicket({ eventId, channel: 'web' | 'partner', userId?: string, buyerEmail, cardNumber })
  -> { ok: true, ticket: { id, code, status: 'pending', eventId } }
   | { ok: false, error: 'invalid_request' | 'event_not_available' | 'sold_out' }
```
Os erros seguem a ordem do brief:
1. **`invalid_request`**: `buyerEmail` não é e-mail válido ou `cardNumber` não casa com `/^\d{16}$/`. Esta checagem vem **antes** de abrir transação, então nenhum ingresso é criado (AC-F3-04).
2. **Transação (`withTransaction`)**, que garante INV-1 e R07:
   1. `lockEvent(tx, eventId)` trava a linha do evento com `SELECT … FOR UPDATE`.
   2. O evento inexistente, ou com `status ≠ 'published'`, dá **`event_not_available`**.
   3. `occupiedSeats(tx, eventId)` ≥ `capacity` dá **`sold_out`**.
   4. Faz `INSERT` em `tickets`:
      - `status='pending'`;
      - `price_cents = event.price_cents` (o preço vigente, INV-3);
      - `card_last4` (o número completo nunca é gravado);
      - `code` único, com até 5 tentativas usando `ON CONFLICT (code) DO NOTHING`.
   5. **Enfileira o job do gateway na mesma transação**, com `boss.send(..., { db: { executeSql: tx.query } , startAfter })`. Se a transação falhar, nem o ingresso nem o job existem. Se ela comitar, os dois existem. Não sobra ingresso `pending` sem resposta.
3. A função responde **sem esperar o gateway** (R06): o tempo de resposta é o de uma transação curta.

**Por que isso garante R07.** O lock serializa todas as compras do mesmo evento. A compra N+1 só
lê `occupiedSeats` depois do `COMMIT` da compra N, então a contagem nunca fica desatualizada.
Eventos diferentes não se bloqueiam. As alternativas consideradas e descartadas foram:
- **contador com `UPDATE … WHERE occupied < capacity`:** exigiria manter um contador sincronizado com os status dos ingressos, o que abre espaço para divergência;
- **`SERIALIZABLE`:** exige um loop de *retry* em toda compra.

**Código do ingresso (P6).** 8 caracteres do alfabeto `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, sem `I`, `O`, `0` e `1`, para evitar ambiguidade na leitura em voz alta na porta.

### 2.2 Gateway simulado (`src/lib/gateway/`)
- `simulateGateway(cardNumber, random = Math.random)` devolve `{ approved, delayMs }`, decidido pelo final do cartão:

  | Final | Resultado | Atraso real (dentro da faixa do brief) |
  |---|---|---|
  | `0001` | aprova | 2,0–4,0 s |
  | `0002` | recusa | 2,0–4,0 s |
  | `0003` | aprova | 30–38 s |
  | `0004` | recusa | 30–38 s |
  | outro | recusa | 2,0–4,0 s |

  Os atrasos ficam no começo das faixas do brief (2–5 s e 30–40 s) por causa da latência de polling do worker, de até 0,5 s. Assim o status chega dentro da faixa, por exemplo "confirmado em até 5 s".
- `delayMs` é multiplicado por `GATEWAY_DELAY_SCALE`. O valor é **1** no modo padrão (`docker-compose.yml`) e **0,01** só nos gates.
- `PAYMENT_GATEWAY` aceita só `simulated`. Qualquer outro valor derruba a subida com uma mensagem clara: não existe gateway real (AC-F3-11).
- **Fila:** pg-boss 10 no mesmo Postgres (schema `pgboss`), fila `gateway-response`, com dados do job `{ ticketId, approved }` e `startAfter = now + delayMs`.
- **Worker** (`src/lib/gateway/worker.ts`): roda dentro do processo do Next, iniciado em `src/instrumentation.ts` (`register()`, só no runtime `nodejs`), com `pollingIntervalSeconds: 0.5` e `batchSize: 10`. Para cada job, chama `applyGatewayResult`.
- **`applyGatewayResult(ticketId, approved)`** é **idempotente e condicional** (INV-2 e R11):
  ```sql
  UPDATE tickets SET status = CASE WHEN $2 THEN 'confirmed' ELSE 'declined' END,
         resolved_at = now(), updated_at = now()
   WHERE id = $1 AND status = 'pending'
  ```
  Um ingresso que deixou de ser `pending`, por exemplo cancelado pela F6, não muda. Retentativas do pg-boss também não causam efeito duplicado.
- A recusa (`declined`) **libera a vaga** automaticamente, porque `occupiedSeats` conta só `pending` e `confirmed` (R08).

### 2.3 Ingressos (`src/lib/tickets/`)
- `types.ts`: `TicketStatus` e os rótulos da UI, exatamente como no brief: `pendente`, `confirmado`, `recusado`, `cancelado` e `estornado`.
- `queries.ts`: `getTicket(id)` e `getTicketByCode(code)` (usados por F4 e F5) e `listUserTickets(userId)` (com nome e data do evento).

### 2.4 Rotas e telas
| Rota | Tipo | Comportamento |
|---|---|---|
| `GET /` | página | vitrine: para cada evento à venda, o nome (link para `/events/{id}`), a data, o local, o preço (`R$ 100,00`) e `Vagas disponíveis: N`. Com `?error=event_not_available`, mostra **Este evento não está à venda**. |
| `GET /events/{id}` | página | evento que não está à venda dá 404. Com vagas: o participante vê o formulário (`cardNumber` e o botão **Comprar ingresso**), o visitante vê o link **Entre para comprar** (`/login?next=/events/{id}`) e o organizador vê **Entre como participante para comprar**. Sem vagas: **Ingressos esgotados** no lugar da compra. |
| `POST /api/events/{id}/purchases` | handler | visitante: `303 → /login?next=/events/{id}`; organizador: `404`. Remove espaços e hífens do cartão e chama `purchaseTicket` (canal `web`, `buyerEmail` = e-mail do usuário). Sucesso: `303 → /me/tickets?ok=purchased`. `invalid_request`: `303 → /events/{id}?error=invalid_card`. `sold_out`: `303 → /events/{id}?error=sold_out`. `event_not_available`: `303 → /?error=event_not_available`. |
| `GET /me/tickets` | página | `requireParticipant`. A tabela tem Evento, Data, Status (rótulo) e Código, **só** dos ingressos do usuário logado. Com `?ok=purchased`, mostra **Compra registrada! Recarregue a página para ver a confirmação.** |

**Mensagens:**
- `invalid_card`: **O número do cartão precisa ter 16 dígitos**;
- `sold_out`: **Ingressos esgotados** (R07).

## 3. Testes (gates)
- **Unitários:** `simulateGateway` (cada final, faixas de atraso e escala) e o alfabeto e o tamanho do código.
- **Integração:** compra cria `pending` com preço vigente e e-mail; cartão inválido não cria linha; rascunho e cancelado dão `event_not_available`; lotação cheia dá `sold_out`; `declined` libera vaga; `applyGatewayResult` não altera ingresso não pendente (AC-F3-10); o job enfileirado é processado pelo worker (com escala 0,01).
- **Concorrência (AC-F3-07):** 30 `purchaseTicket` simultâneos em um evento com lotação 5 resultam em exatamente 5 `ok` e 25 `sold_out`, em **5 eventos novos**. Depois de cada rodada, as ocupadas ficam = 5.

## 4. Riscos
- A latência do worker somada ao atraso precisa caber em 5 s no cartão `0001` (máximo de 4,0 + 0,5 s). Fica coberto por item de contrato com medição real.
- Pool de conexões: 30 compras simultâneas sobre um pool de 20 enfileiram no pool, não no banco. É esperado, e o lock continua sendo a garantia.
