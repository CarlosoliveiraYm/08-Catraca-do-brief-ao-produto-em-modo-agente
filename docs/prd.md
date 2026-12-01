# PRD — Catraca (MVP)

> Fonte: o brief da fundadora (enunciado do desafio, regras R01–R13). Este PRD é a fonte de verdade do
> projeto para agentes implementadores e avaliadores. Specs, planos e contratos de cada feature
> derivam daqui e rastreiam os IDs abaixo.

## 1. Visão

A Catraca vende ingressos para eventos pequenos. O organizador cria e opera os próprios eventos, o
participante compra na vitrine, parceiros compram pela API e o organizador faz o check-in na porta.
A primeira tentativa falhou na **integração**: evento cancelado deixando gente entrar, estorno somado
como receita e overbooking em pico de vendas. Por isso este PRD declara explicitamente o que cada
feature **provê** e **consome** e traz **critérios cross-feature** para cada dependência.

## 2. Glossário e invariantes globais

| Termo | Definição |
|---|---|
| Vagas ocupadas (R05) | ingressos `pending` + `confirmed` do evento |
| Vagas disponíveis (R05) | `capacity − ocupadas`; **0** se o evento está `cancelled` |
| Evento à venda (R02) | `status = 'published'` (o status `cancelled` exclui automaticamente) |
| Canal | `web` (vitrine) ou `partner` (API). Os dois seguem **as mesmas regras** |

**Status do ingresso** (o rótulo aparece na UI, o valor na API):

| Rótulo | Valor | Quando |
|---|---|---|
| pendente | `pending` | compra criada, aguardando o gateway |
| confirmado | `confirmed` | o gateway aprovou |
| recusado | `declined` | o gateway recusou (libera a vaga) |
| cancelado | `cancelled` | estava pendente quando o evento foi cancelado |
| estornado | `refunded` | estava confirmado quando o evento foi cancelado |

`checkedIn` não é status: é o campo `checked_in_at` (nulo ou não).

**Status do evento:** `draft` → `published` → `cancelled`. O cancelamento é irreversível. Pela
premissa P1, um rascunho também pode ser cancelado.

**Invariantes que nenhuma feature pode quebrar:**
- **INV-1 (R07):** para todo evento, ocupadas ≤ `capacity`, mesmo sob concorrência. Toda operação
  que cria ingresso, altera a lotação ou cancela o evento **trava a linha do evento**
  (`SELECT … FOR UPDATE`) dentro de uma transação. O helper que faz isso é único e vem da F2.
- **INV-2 (R08, R11):** a resposta do gateway só altera ingresso em `pending`
  (`UPDATE … WHERE status = 'pending'`). Resposta tardia nunca sobrescreve `cancelled`/`refunded`.
- **INV-3 (R03, R12):** o ingresso guarda `price_cents` no momento da compra. A receita soma esse valor.
- **INV-4 (R13):** toda leitura ou escrita na área de organizador passa pelo helper de posse
  (`getOwnedEvent`), que responde 404 quando o evento não é do organizador logado.

## 3. Premissas (lacunas do brief, decididas com o dono do produto)

- **P1.** Rascunho pode ser cancelado (além do publicado). O cancelamento é irreversível nos dois casos.
- **P2.** Um participante pode comprar vários ingressos do mesmo evento, um por compra.
- **P3.** Evento publicado é editável (nome, data, local, lotação e preço), respeitando R01 e R03,
  até ser cancelado.
- **P4.** Evento de outro organizador, acessado pelo endereço direto, responde 404 sem nenhum dado.
  Visitante é redirecionado ao login; participante recebe 404.
- **P5.** Compra pela API não vincula conta de participante, mesmo com e-mail igual.
- **P6.** O código do ingresso tem 8 caracteres alfanuméricos maiúsculos, único em todo o sistema.
- **P7.** Comprar na vitrine exige estar logado como participante. O visitante vê a vitrine e é levado ao login.
- **P8.** O cancelamento muda os ingressos de forma **síncrona**, na mesma transação, o que cumpre
  com folga o prazo de 10 s da R11.

## 4. Endereços fixos (usados por contratos e avaliadores)

| Endereço | O quê |
|---|---|
| `/` | vitrine (eventos à venda) |
| `/events/{id}` | página pública do evento, com a compra ou "Ingressos esgotados" |
| `/signup`, `/login` (páginas); `POST /api/auth/{signup,login,logout}` | contas |
| `/me/tickets` | "Meus ingressos" |
| `/organizer/events` | lista dos eventos do organizador |
| `/organizer/events/new` | criação de evento |
| `/organizer/events/{id}` | **página de gestão** (R04): editar, publicar, cancelar, check-in e painel |
| `/api/partner/events`, `/api/partner/events/{id}/purchases`, `/api/partner/tickets/{id}` | API de parceiros (contrato fixo do brief) |
| `/api/health` | saúde (usada pelo harness) |

IDs: `evt_` + 10 caracteres, `tkt_` + 10 caracteres e `usr_` + 10 caracteres (base32 minúsculo).

## 5. Features

| ID | Feature | Resumo |
|---|---|---|
| F1 | Fundação e contas | harness, modelo de dados, sessões, cadastro/login/logout, papéis, seed |
| F2 | Eventos do organizador | criar/editar/publicar, página de gestão, posse (R13), lock e contagem de vagas |
| F3 | Vitrine, compra e gateway | vitrine, serviço de compra, gateway simulado assíncrono, "Meus ingressos" |
| F4 | API de parceiros | as 3 rotas do contrato fixo, autenticadas por `X-Api-Key` |
| F5 | Check-in | check-in por código na página de gestão (R10) |
| F7 | Painel | os seis números da R12 na página de gestão |
| F6 | Cancelamento | cancelamento irreversível do evento e efeitos em ingressos, vitrine, API, check-in e painel |

> F6 vem por último de propósito: o cancelamento toca todas as outras features e é onde a primeira
> tentativa quebrou. A numeração F6/F7 é só um identificador, e a ordem real está nas waves.

### F1 — Fundação e contas
**Provê**
- `F1.harness`: `./scripts/up.sh`, `./scripts/down.sh`, `./scripts/gates.sh`, Docker Compose e healthcheck.
- `F1.schema`: migrations com as tabelas `users`, `sessions`, `events` e `tickets` (o modelo completo, incluindo `tickets.price_cents`, `tickets.checked_in_at` e os status das seções 2 e 3).
- `F1.auth`: `getCurrentUser()`, `requireParticipant()`, `requireOrganizer()`, sessão por cookie httpOnly.
- `F1.seed`: organizador A, organizador B e participante (idempotente, roda a cada subida).
- `F1.ui`: layout com navegação, `/signup`, `/login` e `POST /api/auth/logout`.

**Consome:** nada.

**Critérios de aceite**
- **AC-F1-01** Em clone limpo, `./scripts/up.sh` deixa `$WEB` respondendo com a seed carregada, sem nenhum outro passo.
- **AC-F1-02** `./scripts/down.sh` encerra tudo que a subida iniciou: nenhuma porta do produto responde e nenhum container do projeto fica rodando.
- **AC-F1-03** Subir de novo após derrubar funciona sem erro, inclusive a seed, e as credenciais da seed continuam válidas.
- **AC-F1-04** `./scripts/gates.sh` roda typecheck, lint e testes automatizados e termina com código 0 na main.
- **AC-F1-05** O visitante cria conta de participante (nome, e-mail e senha), entra e sai. E-mail duplicado ou mal formado e senha curta são rejeitados com mensagem.
- **AC-F1-06** Não existe cadastro de organizador no produto. As contas de organizador da seed entram e chegam a `/organizer/events`.
- **AC-F1-07 (R13)** O visitante que acessa `/organizer/*` é levado ao login, e o participante recebe 404. Nenhum dos dois vê dado de evento.
- **AC-F1-08** O `AGENTS.md` da raiz tem os comandos de subir, derrubar e gates e o mapa dos artefatos. O `CLAUDE.md` aponta para ele.

### F2 — Eventos do organizador
**Provê**
- `F2.events`: `createEvent`, `updateEvent`, `publishEvent` com as validações R01 e R03, que rejeitam evento `cancelled`.
- `F2.seats`: `lockEvent(tx, id)` (`SELECT … FOR UPDATE`), `occupiedSeats(tx, id)` e `availableSeats(event, occupied)`, a fonte única de R05.
- `F2.catalog`: `listEventsOnSale()`, só `published` (R02).
- `F2.ownership`: `getOwnedEvent(user, id)`, que lança 404 se o evento não for do organizador (R13).
- `F2.page`: `/organizer/events`, `/organizer/events/new` e `/organizer/events/{id}`, com **seções reservadas** para check-in (F5), painel (F7) e cancelamento (F6).

**Consome:** `F1.schema`, `F1.auth`, `F1.ui`.

**Critérios de aceite**
- **AC-F2-01 (R01)** Criar evento exige nome, data/hora de início, local, lotação (inteiro ≥ 1) e preço em reais (> 0). Valores inválidos são rejeitados com mensagem.
- **AC-F2-02 (R01)** Data de início no passado é rejeitada ao criar e ao editar.
- **AC-F2-03 (R02)** Todo evento nasce `draft`. "Publicar" o leva a `published`.
- **AC-F2-04 (R04)** Cada evento tem página de gestão em `/organizer/events/{id}`, onde o organizador edita e publica.
- **AC-F2-05 (R13)** A lista `/organizer/events` mostra só os eventos do organizador logado. A página de gestão e as ações (editar, publicar) de evento de outro organizador respondem 404, sem dado do evento.
- **AC-F2-06 (R03)** Aumentar a lotação é aceito. Reduzi-la abaixo das vagas ocupadas é rejeitado. Reduzi-la até exatamente as ocupadas é aceito. Testado com ingressos de fixture.
- **AC-F2-07 (R03)** Mudar o preço não altera o `price_cents` de ingressos já existentes.
- **AC-F2-08 (R05)** `availableSeats` = lotação − (pendentes + confirmados), e 0 em evento `cancelled`. `declined`, `cancelled` e `refunded` não ocupam vaga (teste unitário).
- **AC-F2-09 (R02)** `listEventsOnSale()` exclui `draft` e `cancelled`.

### F3 — Vitrine, compra e gateway
**Provê**
- `F3.purchase`: `purchaseTicket({ eventId, channel, userId?, buyerEmail, cardNumber })`, que devolve o ingresso `pending` ou um erro `invalid_request | event_not_available | sold_out`, nessa ordem de verificação. É usado pela vitrine e pela API.
- `F3.gateway`: gateway simulado (tabela de finais do cartão) e fila pg-boss com job atrasado, que aplica o resultado com `UPDATE … WHERE status='pending'` (INV-2). O atraso é escalável por `GATEWAY_DELAY_SCALE` só em testes.
- `F3.tickets`: `getTicket(id)`, `getTicketByCode(code)` e listagem por usuário. Código único (P6) e `price_cents` gravado na compra.
- `F3.ui`: `/` (vitrine), `/events/{id}` e `/me/tickets`.

**Consome:** `F1.schema`, `F1.auth`, `F2.seats`, `F2.catalog`.

**Critérios de aceite**
- **AC-F3-01 (R02)** A vitrine lista só eventos à venda, com nome, data, local, preço e vagas disponíveis.
- **AC-F3-02 (R06)** A compra do participante logado cria um ingresso `pending` e responde sem esperar o gateway (< 1 s).
- **AC-F3-03 (R08)** Gateway simulado no modo padrão: o final 0001 confirma em 2–5 s, o 0002 recusa em 2–5 s, o 0003 confirma em 30–40 s, o 0004 recusa em 30–40 s e qualquer outro final recusa em 2–5 s.
- **AC-F3-04** Cartão sem exatamente 16 dígitos é rejeitado **antes** de criar o ingresso (nenhuma linha nova em `tickets`).
- **AC-F3-05 (R05, R06, R08)** O ingresso pendente ocupa vaga até a resposta. A recusa libera a vaga.
- **AC-F3-06 (R07)** Sem vaga, `/events/{id}` exibe **Ingressos esgotados** no lugar do botão de compra, e uma tentativa de compra também responde **Ingressos esgotados**.
- **AC-F3-07 (R07)** Teste automatizado nos gates: 30 compras simultâneas em um evento com lotação 5 resultam em exatamente 5 sucessos e 25 `sold_out`, repetido em pelo menos 5 eventos novos. Ocupadas nunca passam da lotação.
- **AC-F3-08 (R09)** "Meus ingressos" mostra, para cada ingresso do participante logado (e só dele), o evento, o rótulo do status e o código.
- **AC-F3-09 (R03)** O ingresso grava `price_cents` = preço do evento no momento da compra.
- **AC-F3-10 (R11)** O resultado do gateway só é aplicado a ingresso `pending` (teste: ingresso marcado `cancelled` antes do job continua `cancelled`).
- **AC-F3-11** O modo padrão usa o gateway simulado sem nenhuma chave real configurada.

### F4 — API de parceiros
**Provê:** `GET /api/partner/events`, `POST /api/partner/events/{id}/purchases` e `GET /api/partner/tickets/{id}`, com o contrato fixo do brief.

**Consome:** `F2.catalog`, `F2.seats`, `F3.purchase`, `F3.tickets`.

**Critérios de aceite**
- **AC-F4-01** Sem `X-Api-Key` ou com chave inválida, as três rotas respondem `401 {"error":"unauthorized"}`.
- **AC-F4-02 (R02, R05)** `GET /api/partner/events` responde 200 com um array de `{id, name, startsAt, priceCents, availableSeats}`, só com eventos à venda.
- **AC-F4-03 (R06)** A compra válida responde `202 {ticketId, code, status:"pending"}`. Os erros são verificados nesta ordem: `422 invalid_request` (campo faltando, e-mail mal formado ou cartão ≠ 16 dígitos), depois `404 event_not_available` (inexistente, rascunho ou cancelado), depois `409 sold_out`.
- **AC-F4-04 (R09)** `GET /api/partner/tickets/{id}` responde `200 {ticketId, code, eventId, status, checkedIn}` para ingresso de qualquer canal, e `404 {"error":"ticket_not_found"}` se não existir.
- **AC-F4-05 (R07)** Em duas rodadas, cada uma em evento novo com lotação 5, 30 `curl` simultâneos resultam em exatamente 5×202 e 25×409.

### F5 — Check-in
**Provê:** `checkIn(eventId, code)` e o formulário de check-in na seção reservada da página de gestão. Marca `checked_in_at` de forma atômica (`UPDATE … WHERE checked_in_at IS NULL`).

**Consome:** `F2.ownership`, `F2.page`, `F3.tickets`.

**Critérios de aceite** (R10, a primeira condição verdadeira vence)
- **AC-F5-01 (R10)** Código inexistente ou de outro evento → **Ingresso inválido para este evento**.
- **AC-F5-02 (R10)** Evento cancelado → **Evento cancelado** (ou a mensagem no lugar do campo).
- **AC-F5-03 (R10)** Ingresso não confirmado (`pending`, `declined`, `cancelled`, `refunded`) → **Ingresso não confirmado**.
- **AC-F5-04 (R10)** Ingresso que já passou pelo check-in → **Ingresso já utilizado**.
- **AC-F5-05 (R10)** Caso contrário → **Entrada liberada**, e o ingresso passa a ter `checked_in_at`.
- **AC-F5-06 (R10)** Precedência: código de outro evento numa página de evento cancelado → *inválido*. Ingresso pendente de evento cancelado → *Evento cancelado*. Dois check-ins simultâneos do mesmo código geram exatamente um *Entrada liberada*.
- **AC-F5-07 (R13)** O check-in só é aceito pelo dono do evento (outro organizador recebe 404).
- **AC-F5-08 (R10, R13)** A mensagem exibida vem de uma tentativa de check-in **registrada pelo servidor** para este evento e este organizador. Um endereço forjado (ex.: `?checkin=ok`) ou a tentativa de outro organizador não exibe mensagem nenhuma. _(Critério acrescentado depois da entrega, a partir de uma observação do Fluxo do avaliador final.)_

### F7 — Painel
**Provê:** `getDashboard(eventId)` e o painel na seção reservada da página de gestão.

**Consome:** `F2.ownership`, `F2.page`, `F2.seats`, `F3.tickets`, `F4` (vendas pela API) e `F5` (check-ins).

**Critérios de aceite**
- **AC-F7-01 (R12)** O painel mostra Confirmados (inclui os que já fizeram check-in), Pendentes, Check-ins (confirmados com check-in), Vagas disponíveis (R05), Receita e Estornados.
- **AC-F7-02 (R12, R03)** A receita é a soma de `price_cents` dos **confirmados**, formatada em R$ (ex.: `R$ 350,00`). Estornados, recusados, cancelados e pendentes não entram na receita.
- **AC-F7-03 (R12)** Os números são calculados do estado atual dos ingressos, sem contadores paralelos (teste com fixture de todos os status).
- **AC-F7-04 (R13)** Outro organizador não vê o painel (404).

### F6 — Cancelamento
**Provê:** `cancelEvent(user, eventId)` e o botão de cancelar (com confirmação) na seção reservada da página de gestão.

**Consome:** `F2.events`, `F2.seats`, `F2.ownership`, `F2.page`, `F3.tickets`, `F3.gateway`, `F4`, `F5` e `F7`.

**Critérios de aceite**
- **AC-F6-01 (R11)** O organizador cancela um evento publicado (ou rascunho, P1). Em uma transação com o evento travado: o status vira `cancelled`, os `confirmed` viram `refunded` e os `pending` viram `cancelled`.
- **AC-F6-02 (R11)** O cancelamento é irreversível: não há republicação nem edição (a UI não oferece e o servidor rejeita).
- **AC-F6-03 (R11, R07)** Compras concorrentes ao cancelamento não deixam nenhum ingresso `pending` ou `confirmed` em evento cancelado.
- **AC-F6-04 (R13)** Outro organizador não consegue cancelar (404).

## 6. Grafo de dependências e waves

```mermaid
graph LR
  F1 --> F2
  F1 --> F3
  F2 --> F3
  F2 --> F4
  F3 --> F4
  F2 --> F5
  F3 --> F5
  F2 --> F7
  F3 --> F7
  F4 --> F7
  F5 --> F7
  F2 --> F6
  F3 --> F6
  F4 --> F6
  F5 --> F6
  F7 --> F6
```

| Wave | Features | Modo | Por quê |
|---|---|---|---|
| W1 | F1 | sequencial | base de tudo (harness, schema, auth) |
| W2 | F2 | sequencial | o evento e o lock de vagas são consumidos por todos |
| W3 | F3 | sequencial | o serviço de compra é consumido pela API, pelo check-in e pelo painel |
| **W4** | **F4 ∥ F5** | **paralela** (worktrees, um PR cada) | ambas consomem só F2 e F3, sem dependência entre si |
| W5 | F7 | sequencial | soma vendas da API (F4) e check-ins (F5) |
| W6 | F6 | sequencial | o cancelamento atravessa todas as outras |

Conflitos esperados na W4: ambas mexem na página de gestão (F5) e na pasta de rotas `api/` (F4). As
seções reservadas da F2 existem para reduzir esse conflito.

## 7. Critérios cross-feature (um ou mais por aresta do grafo)

Formato: `XC-<provedor>-<consumidor>-NN`. Cada critério fica coberto no contrato da feature **consumidora**.

| ID | Aresta | Regras | Critério |
|---|---|---|---|
| XC-F1-F2-01 | F1→F2 | R13 | O organizador A da seed entra (F1), cria um evento e o vê na sua lista. Um participante logado (F1) que abre `/organizer/events/{id}` desse evento recebe 404. |
| XC-F1-F3-01 | F1→F3 | R09 | Um participante cadastrado pela UI (F1) compra na vitrine e vê o ingresso em "Meus ingressos". Outro participante não vê esse ingresso. O visitante que tenta comprar é levado ao login. |
| XC-F2-F3-01 | F2→F3 | R02 | Evento criado na F2 não aparece na vitrine e não aceita compra enquanto for rascunho. Depois de publicado, aparece com as vagas corretas e aceita compra. |
| XC-F2-F3-02 | F2→F3 | R03, R05 | Depois de compras reais (F3), reduzir a lotação abaixo das ocupadas na F2 é rejeitado. Aumentar é aceito e a vaga nova é vendável na vitrine. |
| XC-F2-F3-03 | F2→F3 | R03 | Depois de mudar o preço na F2, a compra nova grava o preço novo e as anteriores mantêm o antigo. |
| XC-F2-F4-01 | F2→F4 | R02 | O rascunho não aparece em `GET /api/partner/events` e a compra dele responde 404 `event_not_available`. Publicado, aparece com `availableSeats` = lotação e `priceCents` correto. |
| XC-F3-F4-01 | F3→F4 | R05, R06, R07, R08 | A compra pela API ocupa vaga (`availableSeats` cai) e fica `pending`. O cartão 0004 vira `declined` e libera a vaga. Com vagas esgotadas pela API, a vitrine exibe **Ingressos esgotados**. O ingresso comprado na vitrine é consultável pela API. |
| XC-F2-F5-01 | F2→F5 | R04, R13 | O check-in fica na página de gestão do evento. O organizador B não acessa o check-in do evento de A. |
| XC-F3-F5-01 | F3→F5 | R09, R10 | O código de um ingresso confirmado comprado na vitrine (F3) dá **Entrada liberada**. O código pendente ou recusado dá **Ingresso não confirmado**. O código de outro evento dá **Ingresso inválido para este evento**. |
| XC-F2-F7-01 | F2→F7 | R04, R13 | O painel fica na página de gestão. O organizador B não vê o painel do evento de A. |
| XC-F3-F7-01 | F3→F7 | R03, R05, R12 | Com compras na vitrine (preço R$ 100) e preço alterado para R$ 150 antes de outra compra, a receita soma os preços vigentes em cada compra. Pendentes e Vagas disponíveis refletem pendentes e recusas. |
| XC-F4-F7-01 | F4→F7 | R12 | Compras pela API aparecem em Confirmados, Pendentes, Vagas e Receita como as da vitrine. |
| XC-F5-F7-01 | F5→F7 | R10, R12 | Depois de um **Entrada liberada**, Check-ins sobe 1 e Confirmados não muda. Tentativas rejeitadas não mudam Check-ins. |
| XC-F2-F6-01 | F2→F6 | R11 | Depois do cancelamento, a página de gestão não oferece edição nem publicação, e o envio direto da edição é rejeitado. |
| XC-F3-F6-01 | F3→F6 | R02, R11 | Evento cancelado sai da vitrine. Em até 10 s, confirmados ficam `refunded` (o rótulo **estornado** aparece em "Meus ingressos") e pendentes ficam `cancelled`. Um pendente com cartão 0003 continua `cancelled` depois de passados 45 s da compra. |
| XC-F4-F6-01 | F4→F6 | R02, R11 | Evento cancelado sai de `GET /api/partner/events`, a compra responde 404 `event_not_available` e `GET /api/partner/tickets/{id}` mostra `refunded`/`cancelled`. |
| XC-F5-F6-01 | F5→F6 | R10, R11 | No check-in de evento cancelado, o código válido dá **Evento cancelado** (ou a mensagem no lugar do campo). |
| XC-F7-F6-01 | F7→F6 | R05, R11, R12 | Depois do cancelamento, o painel mostra Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 0,00 e Estornados = número de confirmados antes. |

### Critérios de integração final (verificados na main pelo Fluxo do avaliador)
Valem para interações entre features da mesma wave, que não são arestas do grafo:
- **IC-01 (R10, R09)** O check-in (F5) reflete `checkedIn: true` em `GET /api/partner/tickets/{id}` (F4).
- **IC-02** O Fluxo do avaliador do brief (passos 1–17) passa inteiro, a partir de um clone limpo da main.
- **IC-03 (R10, R06)** O código de um ingresso comprado **pela API** (F4) funciona no check-in (F5) como o da vitrine: dá **Entrada liberada** se confirmado e **Ingresso não confirmado** se pendente.

## 8. Rastreabilidade R01–R13

| Regra | Critérios |
|---|---|
| R01 | AC-F2-01, AC-F2-02 |
| R02 | AC-F2-03, AC-F2-09, AC-F3-01, AC-F4-02, XC-F2-F3-01, XC-F2-F4-01, XC-F3-F6-01, XC-F4-F6-01 |
| R03 | AC-F2-06, AC-F2-07, AC-F3-09, XC-F2-F3-02, XC-F2-F3-03, XC-F3-F7-01 |
| R04 | AC-F2-04, XC-F2-F5-01, XC-F2-F7-01 |
| R05 | AC-F2-08, AC-F3-05, AC-F4-02, XC-F2-F3-02, XC-F3-F4-01, XC-F3-F7-01, XC-F7-F6-01 |
| R06 | AC-F3-02, AC-F3-05, AC-F4-03, XC-F3-F4-01 |
| R07 | AC-F3-06, AC-F3-07, AC-F4-05, AC-F6-03, XC-F3-F4-01 |
| R08 | AC-F3-03, AC-F3-05, XC-F3-F4-01 |
| R09 | AC-F3-08, AC-F4-04, XC-F1-F3-01, XC-F3-F5-01, IC-01 |
| R10 | AC-F5-01 … AC-F5-06, AC-F5-08, XC-F3-F5-01, XC-F5-F7-01, XC-F5-F6-01, IC-03 |
| R11 | AC-F3-10, AC-F6-01 … AC-F6-03, XC-F2-F6-01, XC-F3-F6-01, XC-F4-F6-01, XC-F5-F6-01, XC-F7-F6-01 |
| R12 | AC-F7-01 … AC-F7-03, XC-F3-F7-01, XC-F4-F7-01, XC-F5-F7-01, XC-F7-F6-01 |
| R13 | AC-F1-07, AC-F2-05, AC-F5-07, AC-F5-08, AC-F7-04, AC-F6-04, XC-F1-F2-01, XC-F2-F5-01, XC-F2-F7-01 |

## 9. Requisitos não funcionais
- Sobe com um único comando em Linux/macOS com Docker, Git e Node LTS. Todo runtime roda em container.
- Modo padrão: gateway simulado, sem chave real. A chave de parceiro tem valor padrão documentado no README.
- Testes automatizados nos gates, incluindo a rajada de concorrência (AC-F3-07).
- Interface em português do Brasil, com as mensagens **exatamente** como no brief.

## 10. Fora de escopo
- Deploy e qualquer ambiente além do local.
- Gateway de pagamento real, e-mail e notificações.
- App mobile e qualidade visual (nenhum critério avalia design).
- Cadastro de organizador pelo produto.
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência de ingresso pelo participante.
- Atualização em tempo real (basta recarregar a página).
- Tratamento de fuso horário além do básico (o fluxo usa datas com folga de pelo menos um dia).
- Recuperação de senha, edição de perfil e reembolso financeiro real (o estorno é só status).
