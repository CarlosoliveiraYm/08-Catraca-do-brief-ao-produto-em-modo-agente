# Contrato — F5 Check-in

Acordo entre implementador e avaliador. O avaliador executa **cada item** e registra a evidência
conforme `docs/evaluation.md`.

**Convenções de leitura:**
- Nomes e valores de cabeçalho HTTP são comparados sem diferenciar maiúsculas e minúsculas, como manda a RFC 9110.
- As cinco mensagens são comparadas **exatamente**:
  - `Ingresso inválido para este evento`
  - `Evento cancelado`
  - `Ingresso não confirmado`
  - `Ingresso já utilizado`
  - `Entrada liberada`
- "A página mostra M" significa que o HTML do endereço do redirect contém `M` e **não** contém nenhuma das outras quatro mensagens.

## Pré-requisitos de ambiente
- Linux ou macOS, Docker com Compose v2, Git, `curl`, `xargs` e `date`.
- No clone do commit avaliado: `./scripts/down.sh --volumes && ./scripts/up.sh`, em modo padrão.
- Defina no shell (rodando na raiz do clone):
  ```bash
  WEB=http://localhost:3000
  DB() { docker compose exec -T db psql -U catraca -d catraca -tAc "$1"; }
  login() { curl -s -o /dev/null -c "$1" -X POST "$WEB/api/auth/login" \
    --data-urlencode "email=$2" --data-urlencode password=catraca123; }
  FUT=$(date -d '+30 days' '+%Y-%m-%dT20:00' 2>/dev/null || date -v+30d '+%Y-%m-%dT20:00')
  create() { curl -s -o /dev/null -w "%{redirect_url}\n" -b "$1" -X POST "$WEB/api/organizer/events" \
    --data-urlencode "name=$2" --data-urlencode "startsAt=$FUT" --data-urlencode "venue=Bar do Teste" \
    --data-urlencode "capacity=$3" --data-urlencode "price=$4" | sed -E 's#.*/organizer/events/([^?]+).*#\1#'; }
  publish() { curl -s -o /dev/null -b "$1" -X POST "$WEB/api/organizer/events/$2/publish"; }
  # buyc <eventId> <cartão> -> imprime o CÓDIGO do ingresso comprado na vitrine pelo participante da seed
  buyc() { curl -s -o /dev/null -b p.jar -X POST "$WEB/api/events/$1/purchases" --data-urlencode "cardNumber=$2";
    DB "select code from tickets where event_id='$1' order by created_at desc limit 1"; }
  # checkin <jar> <eventId> <código> -> "<status> <redirect_url>"
  checkin() { curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" -b "$1" -X POST \
    "$WEB/api/organizer/events/$2/checkin" --data-urlencode "code=$3"; }
  # show <jar> <url>: HTML da página do redirect
  show() { curl -s -b "$1" "$2"; }
  chk() { DB "select coalesce(checked_in_at::text,'NULL') from tickets where code='$1'"; }
  login a.jar organizador.a@catraca.dev; login b.jar organizador.b@catraca.dev; login p.jar participante@catraca.dev
  ```

## Itens verificáveis

### C-01 — Entrada liberada para ingresso confirmado (AC-F5-05, XC-F3-F5-01, XC-F2-F5-01)
1. `E=$(create a.jar "Check C01" 10 50); publish a.jar $E; C1=$(buyc $E 4000000000000001); sleep 5`. Depois, `DB "select status from tickets where code='$C1'"` → `confirmed`.
2. A página `$WEB/organizer/events/$E` (com `a.jar`) contém `id="checkin"` e um formulário com `action="/api/organizer/events/$E/checkin"` e o campo `name="code"`.
3. `R=$(checkin a.jar $E $C1); echo "$R"` → `303` para `…/organizer/events/$E?checkin=ok…`. `show a.jar "$(echo $R | cut -d' ' -f2)"` mostra `Entrada liberada`.
4. `chk $C1` não é `NULL`, e o `status` continua `confirmed`, porque check-in não é status.

### C-02 — Ingresso já utilizado (AC-F5-04)
`checkin a.jar $E $C1` → `303 …checkin=already_used…`. A página mostra `Ingresso já utilizado`, e
`chk $C1` é igual ao valor do C-01, sem ser sobrescrito.

### C-03 — Ingresso não confirmado (AC-F5-03)
1. `CP=$(buyc $E 4000000000000003)`: pendente, com resposta em 30–40 s. `checkin a.jar $E $CP` → a página mostra `Ingresso não confirmado`.
2. `CD=$(buyc $E 4000000000000002); sleep 6`. O status é `declined`. `checkin a.jar $E $CD` → a página mostra `Ingresso não confirmado`.
3. `chk $CP` e `chk $CD` → `NULL`.

### C-04 — Ingresso inválido para este evento (AC-F5-01)
1. `checkin a.jar $E ZZZZZZZZ` → a página mostra `Ingresso inválido para este evento`.
2. Ingresso confirmado de **outro evento de A**: `E2=$(create a.jar "Check C04" 5 50); publish a.jar $E2; C2=$(buyc $E2 4000000000000001); sleep 5; checkin a.jar $E $C2` → `Ingresso inválido para este evento`, e `chk $C2` → `NULL`.
3. Ingresso confirmado de **um evento do organizador B**: `EB=$(create b.jar "Check de B" 5 20); publish b.jar $EB; C3=$(buyc $EB 4000000000000001); sleep 5; checkin a.jar $E $C3` → `Ingresso inválido para este evento`.

### C-05 — Evento cancelado e a precedência (AC-F5-02, AC-F5-06)
1. `X=$(create a.jar "Check C05" 5 50); publish a.jar $X; CX=$(buyc $X 4000000000000001); sleep 5; CXP=$(buyc $X 4000000000000003)`. Agora há um confirmado e um pendente.
2. O cancelamento é simulado como a F6 fará: `DB "update events set status='cancelled', cancelled_at=now() where id='$X'"`, depois `DB "update tickets set status = case status when 'confirmed' then 'refunded' when 'pending' then 'cancelled' else status end where event_id='$X'"`.
3. `checkin a.jar $X $CX` → `Evento cancelado`. `checkin a.jar $X $CXP` → `Evento cancelado`.
4. `checkin a.jar $X $C1` (código de outro evento) → `Ingresso inválido para este evento`, porque a regra 1 vem antes da 2.
5. A página de `$X` continua com o campo de check-in (`name="code"`), como decidido na spec 2.1.

### C-06 — Normalização do código e check-ins simultâneos (AC-F5-06)
1. `C5=$(buyc $E 4000000000000001); sleep 5`. Com o código em minúsculas e espaços (`"  $(echo $C5 | tr A-Z a-z)  "`), `checkin a.jar $E "…"` → `Entrada liberada`.
2. `C6=$(buyc $E 4000000000000001); sleep 5`. Depois, 10 check-ins simultâneos:
   ```bash
   seq 10 | xargs -P 10 -I{} curl -s -o /dev/null -w "%{redirect_url}\n" -b a.jar -X POST \
     "$WEB/api/organizer/events/$E/checkin" --data-urlencode "code=$C6" \
     | sed -E 's#.*checkin=([a-z_]+).*#\1#' | sort | uniq -c
   ```
   O resultado é exatamente `1 ok` e `9 already_used`.

### C-07 — Só o dono do evento faz check-in (AC-F5-07, XC-F2-F5-01)
Com `C7=$(buyc $E 4000000000000001); sleep 5` (confirmado, ainda sem check-in):
1. Organizador B: `checkin b.jar $E $C7` → `404`. `curl -s -o /dev/null -w "%{http_code}" -b b.jar $WEB/organizer/events/$E` → `404`.
2. Participante: `checkin p.jar $E $C7` → `404`.
3. Visitante: `checkin /dev/null $E $C7` → `303` para `/login…`.
4. Depois dos três casos, `chk $C7` → `NULL`. Por fim, `checkin a.jar $E $C7` → `Entrada liberada`.

### C-10 — A mensagem não pode ser forjada pela URL (AC-F5-08)
1. `C8=$(buyc $E 4000000000000001); sleep 5; R=$(checkin a.jar $E $C8)`. O redirect contém `checkin=ok` e `attempt=<uuid>`. A página do redirect mostra `Entrada liberada`, o código `$C8` e `registrado às`.
2. Endereço forjado, sem tentativa: `show a.jar "$WEB/organizer/events/$E?checkin=ok&code=FORJADO1"` **não** contém nenhuma das cinco mensagens.
3. Resultado trocado na URL: pegue o `attempt` do passo 1 e abra `…/organizer/events/$E?checkin=invalid&attempt=<uuid>`. A página mostra `Entrada liberada`, o resultado **gravado**, e **não** `Ingresso inválido para este evento`.
4. Tentativa reaproveitada em outro evento: `show a.jar "$WEB/organizer/events/$E2?attempt=<uuid do passo 1>"`, com `$E2` do C-04, **não** contém nenhuma das cinco mensagens.
5. UUID inexistente ou malformado (`?attempt=00000000-0000-0000-0000-000000000000` e `?attempt=xyz`): a página responde `200`, sem nenhuma das cinco mensagens.
6. `DB "select result, code from checkin_attempts where id='<uuid do passo 1>'"` → `ok|$C8`.

### C-08 — Testes da F5 nos gates
`./scripts/gates.sh npx vitest run tests/checkin --reporter=verbose` → código 0. A saída aprova
testes cujos nomes contêm `AC-F5-01` a `AC-F5-08`. O avaliador **lê** `tests/checkin/` e confirma
que o teste de concorrência dispara check-ins simultâneos do mesmo código e exige exatamente um
`ok`.

### C-09 — Gates
`./scripts/gates.sh` → código 0 e `GATES: OK`.

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| AC-F5-01 (R10) | C-04, C-08 |
| AC-F5-02 (R10) | C-05, C-08 |
| AC-F5-03 (R10) | C-03, C-08 |
| AC-F5-04 (R10) | C-02, C-08 |
| AC-F5-05 (R10) | C-01, C-08 |
| AC-F5-06 (R10) | C-05, C-06, C-08 |
| AC-F5-07 (R13) | C-07, C-08 |
| AC-F5-08 (R10, R13) | C-10, C-08 |
| XC-F2-F5-01 (R04, R13) | C-01, C-07 |
| XC-F3-F5-01 (R09, R10) | C-01, C-03, C-04 |

O código comprado **pela API** (F4) no check-in, e o reflexo do check-in em `checkedIn` na API
(IC-01 e IC-03), dependem da F4, que é desenvolvida em paralelo. Eles são verificados na `main`
depois do merge das duas features.
