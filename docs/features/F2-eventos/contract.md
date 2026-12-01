# Contrato — F2 Eventos do organizador

Acordo entre implementador e avaliador. O avaliador executa **cada item** e registra a evidência
conforme `docs/evaluation.md`.

**Convenções de leitura:**
- Nomes e valores de cabeçalho HTTP são comparados **sem diferenciar maiúsculas e minúsculas**, como manda a RFC 9110.
- Textos de página são comparados **exatamente**.
- "Contém X" significa que `X` aparece no HTML da resposta.

## Pré-requisitos de ambiente
- Linux ou macOS, Docker com Compose v2, Git, `curl` e GNU `date` ou BSD `date`.
- No clone do commit avaliado: `./scripts/down.sh --volumes && ./scripts/up.sh`.
- Defina no shell (rodando na raiz do clone):
  ```bash
  WEB=http://localhost:3000
  DB() { docker compose exec -T db psql -U catraca -d catraca -tAc "$1"; }
  login() { curl -s -o /dev/null -c "$1" -X POST "$WEB/api/auth/login" \
    --data-urlencode "email=$2" --data-urlencode password=catraca123; }
  FUT=$(date -d '+30 days' '+%Y-%m-%dT20:00' 2>/dev/null || date -v+30d '+%Y-%m-%dT20:00')
  PAST=$(date -d '-1 day' '+%Y-%m-%dT20:00' 2>/dev/null || date -v-1d '+%Y-%m-%dT20:00')
  # create <jar> <nome> <lotação> <preço> [startsAt] -> imprime "<status> <redirect_url>"
  create() { curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" -b "$1" -X POST "$WEB/api/organizer/events" \
    --data-urlencode "name=$2" --data-urlencode "startsAt=${5:-$FUT}" --data-urlencode "venue=Bar do Teste" \
    --data-urlencode "capacity=$3" --data-urlencode "price=$4"; }
  # edit <jar> <id> <nome> <lotação> <preço> [startsAt]
  edit() { curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" -b "$1" -X POST "$WEB/api/organizer/events/$2" \
    --data-urlencode "name=$3" --data-urlencode "startsAt=${6:-$FUT}" --data-urlencode "venue=Bar do Teste" \
    --data-urlencode "capacity=$4" --data-urlencode "price=$5"; }
  publish() { curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" -b "$1" -X POST "$WEB/api/organizer/events/$2/publish"; }
  idof() { sed -E 's#.*/organizer/events/([^?]+).*#\1#'; }
  # ticket <eventId> <status>: ingresso de fixture (a F3 ainda não existe)
  ticket() { DB "INSERT INTO tickets (id,event_id,code,status,price_cents,channel,buyer_email,card_last4)
    VALUES ('tkt_'||substr(md5(random()::text),1,10),'$1',upper(substr(md5(random()::text),1,8)),'$2',
    (SELECT price_cents FROM events WHERE id='$1'),'partner','fx@example.com','0001')"; }
  login a.jar organizador.a@catraca.dev; login b.jar organizador.b@catraca.dev; login p.jar participante@catraca.dev
  ```

## Itens verificáveis

### C-01 — Criar evento: nasce rascunho, com página de gestão própria (AC-F2-01, AC-F2-03, AC-F2-04, XC-F1-F2-01)
1. `R=$(create a.jar "Evento C01" 2 "100,00"); echo "$R"; E1=$(echo "$R" | idof)` → `303` para `…/organizer/events/evt_…?ok=created`.
2. `DB "select status, capacity, price_cents, organizer_id from events where id='$E1'"` → `draft|2|10000|usr_orga000001`.
3. `curl -s -b a.jar "$(echo "$R" | cut -d' ' -f2)"` (o endereço do redirect, com `?ok=created`) → `200`, e o HTML contém `Evento C01`, `Rascunho` e `Evento criado`.
4. `curl -s -b a.jar $WEB/organizer/events` contém `Evento C01` e um link para `/organizer/events/$E1`.

### C-02 — Dados inválidos são rejeitados, com mensagem (AC-F2-01)
Para cada linha, `create a.jar …` → `303` para `/organizer/events/new?error=<código>…`. A página
nesse endereço contém o texto, e `DB "select count(*) from events"` não muda.

| Chamada | Código | Texto |
|---|---|---|
| `create a.jar "" 2 100` | `invalid_name` | `Informe o nome do evento` |
| a mesma chamada de `create`, mas com `venue=` vazio (curl manual) | `invalid_venue` | `Informe o local do evento` |
| `create a.jar X 0 100` | `invalid_capacity` | `A lotação precisa ser um número inteiro maior ou igual a 1` |
| `create a.jar X 2.5 100` | `invalid_capacity` | (mesmo texto) |
| `create a.jar X 2 0` | `invalid_price` | `O preço precisa ser maior que zero` |
| `create a.jar X 2 abc` | `invalid_price` | (mesmo texto) |
| `create a.jar X 2 100 amanha` | `invalid_starts_at` | `Informe uma data e hora de início válidas` |

### C-03 — Data de início no passado é rejeitada ao criar e ao editar (AC-F2-02)
1. `create a.jar "Ontem" 2 100 "$PAST"` → `303` para `…/new?error=past_starts_at…`, a página contém `A data de início precisa estar no futuro`, e não existe evento com nome `Ontem`.
2. `edit a.jar $E1 "Evento C01" 2 100 "$PAST"` → `303` para `…/$E1?error=past_starts_at`, a página contém o mesmo texto, e `starts_at` de `$E1` não muda (compare antes e depois).

### C-04 — Publicar (AC-F2-03, AC-F2-04)
1. `publish a.jar $E1` → `303` para `…/$E1?ok=published`. Em seguida, `DB "select status from events where id='$E1'"` → `published`.
2. `curl -s -b a.jar "$WEB/organizer/events/$E1?ok=published"` (o endereço do redirect) contém `Publicado` e `Evento publicado`, e **não** contém `/api/organizer/events/$E1/publish`, ou seja, não tem mais o botão de publicar.
3. `publish a.jar $E1` de novo → `303` sem `error=`, e o status continua `published`.

### C-05 — Lotação versus vagas ocupadas (AC-F2-06)
1. `E2=$(create a.jar "Evento C05" 3 100 | idof)`. Depois, `ticket $E2 pending; ticket $E2 confirmed; ticket $E2 declined`, o que dá 2 ocupadas.
2. `edit a.jar $E2 "Evento C05" 1 100` → `303` para `…?error=capacity_below_occupied`. A página contém `A lotação não pode ser menor que as vagas ocupadas (2)`, e `capacity` continua `3`.
3. `edit a.jar $E2 "Evento C05" 2 100` → `303 …?ok=updated`, com `capacity` = `2` (igual às ocupadas é aceito).
4. `edit a.jar $E2 "Evento C05" 5 100` → `303 …?ok=updated`, com `capacity` = `5`.

### C-06 — Mudar o preço não altera ingressos já existentes (AC-F2-07)
1. Com `$E2` (os ingressos do C-05 têm `price_cents` = 10000), rode `edit a.jar $E2 "Evento C05" 5 "150,00"` → `ok=updated`.
2. `DB "select price_cents from events where id='$E2'"` → `15000`.
3. `DB "select distinct price_cents from tickets where event_id='$E2'"` → só `10000`.

### C-07 — Cada organizador só vê e opera os próprios eventos (AC-F2-05, XC-F1-F2-01)
1. `curl -s -b b.jar $WEB/organizer/events` → `200`, e **não** contém `Evento C01` nem `Evento C05`.
2. `curl -s -o out.html -w "%{http_code}" -b b.jar $WEB/organizer/events/$E1` → `404`, e `out.html` não contém `Evento C01`, `Bar do Teste` nem `Rascunho`/`Publicado`.
3. Como B, `edit b.jar $E1 "Hackeado" 99 1` → `404`, e o nome de `$E1` no banco continua `Evento C01`.
4. Como B, um rascunho de A: `E3=$(create a.jar "Rascunho de A" 2 100 | idof); publish b.jar $E3` → `404`, e `$E3` continua `draft`.
5. Participante: `curl -s -o out.html -w "%{http_code}" -b p.jar $WEB/organizer/events/$E1` → `404` sem `Evento C01`; `edit p.jar $E1 X 9 9` → `404`.
6. Visitante: `curl -s -o /dev/null -w "%{http_code} %{redirect_url}" $WEB/organizer/events/$E1` → `307` para `/login…`, e `edit /dev/null $E1 X 9 9` (sem cookie) → `303` para `/login…`. Nos dois casos, `$E1` não muda.

### C-08 — Vagas disponíveis e catálogo (AC-F2-08, AC-F2-09)
Ainda não há rota pública (vitrine e API vêm em F3 e F4). A verificação é por testes nomeados:
`./scripts/gates.sh npx vitest run tests/events --reporter=verbose` → código 0. A saída lista e
aprova testes cujos nomes contêm:
- `AC-F2-08`: `availableSeats` = lotação − (pending + confirmed); 0 em cancelado; declined, cancelled e refunded não ocupam;
- `AC-F2-09`: `listEventsOnSale` exclui draft e cancelled e traz `availableSeats` correto.

O avaliador **lê** esses testes em `tests/events/` e confirma que as asserções verificam o que o nome diz.

### C-09 — Página de gestão com as seções reservadas (AC-F2-04)
O HTML de `curl -s -b a.jar $WEB/organizer/events/$E2` contém:
- `id="checkin"`, `id="painel"` e `id="cancelamento"`;
- um formulário com `action="/api/organizer/events/$E2"` e os campos `name`, `startsAt`, `venue`, `capacity` e `price`, já preenchidos com os valores atuais (o nome `Evento C05` e a lotação `5`).

### C-10 — Evento cancelado não é editado nem publicado (spec 2.2, preparação para F6)
1. `E4=$(create a.jar "Evento C10" 2 100 | idof); DB "update events set status='cancelled', cancelled_at=now() where id='$E4'"`.
2. `edit a.jar $E4 "Mudou" 9 100` → `303 …?error=event_cancelled`, a página contém `Este evento está cancelado e não pode ser editado nem publicado` _(texto alterado depois da avaliação original da F2: ver spec, seção 4)_, e o nome continua `Evento C10`.
3. `publish a.jar $E4` → `303 …?error=event_cancelled`, e o status continua `cancelled`.
4. A página de `$E4` contém `Cancelado` e **não** contém `action="/api/organizer/events/$E4"`, ou seja, não tem formulário de edição.

### C-11 — Gates
`./scripts/gates.sh` → código 0 e `GATES: OK`.

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| AC-F2-01 (R01) | C-01, C-02 |
| AC-F2-02 (R01) | C-03 |
| AC-F2-03 (R02) | C-01, C-04 |
| AC-F2-04 (R04) | C-01, C-04, C-09 |
| AC-F2-05 (R13) | C-07 |
| AC-F2-06 (R03) | C-05 |
| AC-F2-07 (R03) | C-06 |
| AC-F2-08 (R05) | C-08 |
| AC-F2-09 (R02) | C-08 |
| XC-F1-F2-01 (R13) | C-01, C-07 |

Os critérios cross-feature em que a F2 é a **provedora** (XC-F2-F3-*, XC-F2-F4-01, XC-F2-F5-01,
XC-F2-F7-01 e XC-F2-F6-01) ficam nos contratos das consumidoras.
