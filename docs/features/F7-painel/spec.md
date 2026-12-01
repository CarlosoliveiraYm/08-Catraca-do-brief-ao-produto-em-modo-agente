# Spec — F7 Painel

- **PRD:** `docs/prd.md` → F7 (AC-F7-01 … AC-F7-04), XC-F2-F7-01, XC-F3-F7-01, XC-F4-F7-01 e XC-F5-F7-01
- **Wave:** W5 (sequencial)
- **Consome:** `F2.ownership` e `F2.page` (seção `#painel`), `F2.seats` (`availableSeats`), `F3.tickets` (status e `price_cents`), F4 (ingressos do canal `partner`) e F5 (`checked_in_at`)
- **Provê:** `getDashboard(eventId)` e o painel da página de gestão

## 1. Escopo
Os seis números da R12, calculados **sempre do estado atual dos ingressos**, sem contadores
paralelos. Esse é o antídoto para o "painel que somava estorno como receita" da primeira tentativa.
As vendas da vitrine e da API entram igualmente, porque estão na mesma tabela.

## 2. Decisões técnicas

### 2.1 `getDashboard(eventId)` (`src/lib/dashboard/service.ts`)
Uma única consulta agregada:
```sql
SELECT count(*) FILTER (WHERE status = 'confirmed')                               AS confirmed,
       count(*) FILTER (WHERE status = 'pending')                                 AS pending,
       count(*) FILTER (WHERE status = 'confirmed' AND checked_in_at IS NOT NULL) AS checkins,
       count(*) FILTER (WHERE status = 'refunded')                                AS refunded,
       COALESCE(sum(price_cents) FILTER (WHERE status = 'confirmed'), 0)          AS revenue_cents
  FROM tickets WHERE event_id = $1
```
| Número (R12) | Definição |
|---|---|
| Confirmados | `confirmed`, **incluindo** os que já passaram pelo check-in |
| Pendentes | `pending` |
| Check-ins | `confirmed` com `checked_in_at` preenchido |
| Vagas disponíveis | `availableSeats(event, confirmed + pending)` (F2, R05): 0 em evento cancelado |
| Receita | soma de `price_cents` dos `confirmed`, com o **preço gravado em cada compra** (INV-3). Estornados, recusados, cancelados e pendentes ficam fora. |
| Estornados | `refunded` |

### 2.2 Tela
Em `src/app/organizer/events/[id]/sections/painel.tsx`, a seção `#painel` mostra uma lista com um
item por número. Cada item é **uma string única**, conforme a regra do `AGENTS.md`, e tem um
`data-metric` para facilitar a verificação:

```html
<li data-metric="confirmed">Confirmados: 3</li>
<li data-metric="pending">Pendentes: 0</li>
<li data-metric="checkins">Check-ins: 0</li>
<li data-metric="available">Vagas disponíveis: 0</li>
<li data-metric="revenue">Receita: R$ 350,00</li>
<li data-metric="refunded">Estornados: 0</li>
```
- A receita usa `formatBRL`, com espaço comum.
- Em `page.tsx`, a única mudança é a seção virar `async`. Ela continua recebendo `event`, então a chamada `<PainelSection event={event} />` não muda.
- **R13** vem de graça: a seção só é renderizada depois de `requireOrganizer` e `getOwnedEventOr404`.

## 3. Testes (gates), com nomes contendo o ID do critério
- `AC-F7-01` e `AC-F7-03`: fixture com todos os status, check-in e evento cancelado, comparando cada número com a contagem esperada.
- `AC-F7-02`: receita com preços diferentes por ingresso (alteração de preço entre compras) e estornados fora da receita.
- `XC-F3-F7-01` e `XC-F4-F7-01`: compras reais por `purchaseTicket` nos canais `web` e `partner`, mais o gateway (escala 0,01), refletidas no painel.
- `XC-F5-F7-01`: `checkIn` real (F5) aumenta Check-ins sem mudar Confirmados.
