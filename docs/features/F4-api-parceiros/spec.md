# Spec — F4 API de parceiros

- **PRD:** `docs/prd.md` → F4 (AC-F4-01 … AC-F4-05), XC-F2-F4-01 e XC-F3-F4-01
- **Wave:** W4 (**paralela** com a F5). Branch `feat/F4-api-parceiros`, worktree `.worktrees/F4`.
- **Consome:** `F2.catalog` (`listEventsOnSale`), `F3.purchase` (`purchaseTicket`), `F3.tickets` (`getTicket`)
- **Provê:** as 3 rotas do **contrato fixo** do brief (seção "API de parceiros" do enunciado), detalhado na seção 2 desta spec

## 1. Escopo
Só a camada HTTP da API de parceiros. **Nenhuma regra de negócio nova**: lotação, ordem de erros
de compra, preço e status vêm do serviço da F3. A F4 não toca na página de gestão nem em arquivos
da F5.

## 2. Decisões técnicas

### 2.1 Arquivos
| Arquivo | Conteúdo |
|---|---|
| `src/lib/partner/auth.ts` | `checkPartnerKey(req)`: compara `X-Api-Key` com `PARTNER_API_KEY` usando `timingSafeEqual` |
| `src/lib/partner/http.ts` | `json(status, body)` e `partnerError(status, code)` |
| `src/app/api/partner/events/route.ts` | `GET` |
| `src/app/api/partner/events/[id]/purchases/route.ts` | `POST` |
| `src/app/api/partner/tickets/[id]/route.ts` | `GET` |

### 2.2 Autenticação (todas as rotas)
- A chave é o **primeiro** passo: sem o cabeçalho `X-Api-Key`, com valor vazio ou com valor diferente de `PARTNER_API_KEY`, a resposta é `401 {"error":"unauthorized"}`. Isso vale até para ids inexistentes, para não revelar nada sem chave.
- Se `PARTNER_API_KEY` não estiver definida no ambiente, toda chave é inválida (fail closed).
- O padrão do `docker-compose.yml` é `catraca-parceiro-2026`, documentado no README.

### 2.3 `GET /api/partner/events`
Responde `200` com um array em ordem de início. Cada item tem exatamente os campos abaixo:
```json
{ "id": "evt_…", "name": "…", "startsAt": "2026-12-05T21:00:00-03:00", "priceCents": 10000, "availableSeats": 2 }
```
- A lista vem de `listEventsOnSale()`, que traz só eventos publicados e não cancelados (R02).
- `availableSeats` é o valor de R05.
- `startsAt` é ISO 8601 com offset `-03:00` (`toIsoWithOffset`).

### 2.4 `POST /api/partner/events/{eventId}/purchases`
- **Corpo:** JSON com `buyerEmail` e `cardNumber`.
- Corpo que não é JSON, ou não é um objeto, gera `422 {"error":"invalid_request"}`. Campo faltando ou com o tipo errado (por exemplo, `cardNumber` numérico) também gera `422 invalid_request`. Para isso, a rota repassa ao serviço o valor como veio, e o serviço exige string.
- A rota chama `purchaseTicket({ eventId, channel: 'partner', userId: null, buyerEmail, cardNumber })`. A compra não se vincula a nenhuma conta (P5).
- **Mapeamento das respostas.** A ordem dos erros é garantida pelo serviço.

  | Resultado do serviço | Resposta |
  |---|---|
  | `ok` | `202 {"ticketId","code","status":"pending"}` |
  | `invalid_request` | `422 {"error":"invalid_request"}` |
  | `event_not_available` | `404 {"error":"event_not_available"}` |
  | `sold_out` | `409 {"error":"sold_out"}` |

### 2.5 `GET /api/partner/tickets/{ticketId}`
- Responde `200 {"ticketId","code","eventId","status","checkedIn"}` para ingresso de **qualquer canal**, vitrine ou API.
- `status` usa o valor da API: `pending`, `confirmed`, `declined`, `cancelled` ou `refunded`.
- `checkedIn` é booleano.
- Ingresso inexistente: `404 {"error":"ticket_not_found"}`.

### 2.6 Respostas
- Sempre `Content-Type: application/json`, sem campos extras e com `Cache-Control: no-store`.
- Rotas com `export const dynamic = "force-dynamic"`.

## 3. Testes (gates), com nomes contendo o ID do critério
- `AC-F4-01`: as três rotas, sem chave, com chave errada e com chave vazia, respondem 401.
- `AC-F4-02`: o formato exato do item da listagem, sem rascunho nem cancelado, e `availableSeats` correto.
- `AC-F4-03`: 202 com formato exato; 422 nos casos de corpo inválido; 404 e 409; e a **ordem** dos erros (corpo inválido em evento rascunho dá 422; corpo válido em evento lotado e cancelado dá 404).
- `AC-F4-04`: o formato do ingresso, ingresso da vitrine consultável e 404.
- `AC-F4-05`: 30 POSTs simultâneos pela rota em lotação 5 dão exatamente 5×202 e 25×409, em 2 eventos.

Os testes chamam os **handlers das rotas** diretamente (`GET(new Request(...))`), então cobrem a camada HTTP sem precisar subir o Next.

## 4. Riscos
O conflito de merge esperado com a F5 é só em `state.json`, porque a F4 não altera arquivos existentes de `src/`.
