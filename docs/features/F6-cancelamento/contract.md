# Contrato — F6 Cancelamento

Acordo entre implementador e avaliador. O avaliador executa **cada item** e registra a evidência
conforme `docs/evaluation.md`.

**Convenções de leitura:**
- Nomes e valores de cabeçalho HTTP são comparados sem diferenciar maiúsculas e minúsculas, como manda a RFC 9110.
- Corpos JSON são comparados pelas chaves e valores.
- O helper `painel` devolve as seis linhas do painel sem repetição, porque o payload RSC do Next.js repete o texto da página.
- Tempos são medidos com `date +%s`.

## Pré-requisitos de ambiente
- Linux ou macOS, Docker com Compose v2, Git, `curl`, `xargs`, `date` e Node.js (usado para interpretar JSON).
- No clone do commit avaliado: `./scripts/down.sh --volumes && ./scripts/up.sh`, em modo padrão, com os atrasos reais do gateway.
- Defina no shell (rodando na raiz do clone):
  ```bash
  WEB=http://localhost:3000; API=$WEB; KEY=catraca-parceiro-2026
  DB() { docker compose exec -T db psql -U catraca -d catraca -tAc "$1"; }
  login() { curl -s -o /dev/null -c "$1" -X POST "$WEB/api/auth/login" \
    --data-urlencode "email=$2" --data-urlencode password=catraca123; }
  FUT=$(date -d '+30 days' '+%Y-%m-%dT20:00' 2>/dev/null || date -v+30d '+%Y-%m-%dT20:00')
  create() { curl -s -o /dev/null -w "%{redirect_url}\n" -b "$1" -X POST "$WEB/api/organizer/events" \
    --data-urlencode "name=$2" --data-urlencode "startsAt=$FUT" --data-urlencode "venue=Bar do Teste" \
    --data-urlencode "capacity=$3" --data-urlencode "price=$4" | sed -E 's#.*/organizer/events/([^?]+).*#\1#'; }
  edit() { curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" -b "$1" -X POST "$WEB/api/organizer/events/$2" \
    --data-urlencode "name=$3" --data-urlencode "startsAt=$FUT" --data-urlencode "venue=Bar do Teste" \
    --data-urlencode "capacity=$4" --data-urlencode "price=$5"; }
  publish() { curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" -b "$1" -X POST "$WEB/api/organizer/events/$2/publish"; }
  cancel() { curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" -b "$1" -X POST \
    "$WEB/api/organizer/events/$2/cancel" --data-urlencode confirm=yes; }
  webbuy() { curl -s -o /dev/null -b p.jar -X POST "$WEB/api/events/$1/purchases" --data-urlencode "cardNumber=$2"; }
  apibuy() { curl -s -w "\n%{http_code}\n" -X POST "$API/api/partner/events/$1/purchases" -H "X-Api-Key: $KEY" \
    -H "Content-Type: application/json" -d "{\"buyerEmail\":\"cancel@example.com\",\"cardNumber\":\"$2\"}"; }
  field() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s.split("\n")[0]);console.log(j[process.argv[1]])})' "$1"; }
  tstatus() { curl -s -H "X-Api-Key: $KEY" "$API/api/partner/tickets/$1" | field status; }
  listed() { curl -s -H "X-Api-Key: $KEY" "$API/api/partner/events" | grep -c "$1"; }
  checkinmsg() { U=$(curl -s -o /dev/null -w "%{redirect_url}" -b a.jar -X POST "$WEB/api/organizer/events/$1/checkin" --data-urlencode "code=$2");
    curl -s -b a.jar "$U" | grep -oE 'Entrada liberada|Ingresso já utilizado|Ingresso não confirmado|Ingresso inválido para este evento|Evento cancelado' | sort -u; }
  painel() { curl -s -b a.jar "$WEB/organizer/events/$1" | grep -oE '(Confirmados|Pendentes|Check-ins|Vagas disponíveis|Estornados): [0-9]+|Receita: R\$ [0-9.]+,[0-9]{2}' | awk '!seen[$0]++'; }
  login a.jar organizador.a@catraca.dev; login b.jar organizador.b@catraca.dev; login p.jar participante@catraca.dev
  ```

## Itens verificáveis

### C-01 — Cancelamento com pendente lento e confirmado: transições imediatas (AC-F6-01, XC-F4-F6-01)
Reproduz os passos 12 e 13 do Fluxo do avaliador:
1. `E3=$(create a.jar "Cancel E3" 5 "50,00"); publish a.jar $E3`.
2. `T0=$(date +%s); T5=$(apibuy $E3 4000000000000003 | field ticketId); R6=$(apibuy $E3 4000000000000001); T6=$(echo "$R6" | field ticketId); C6=$(echo "$R6" | field code); sleep 5`. Em seguida, `tstatus $T6` → `confirmed` e `tstatus $T5` → `pending`.
3. Antes de `T0 + 30` s: `cancel a.jar $E3` → `303` para `…/organizer/events/$E3?ok=cancelled`. A página nesse endereço contém `Cancelamento realizado` e `Este evento foi cancelado. O cancelamento é irreversível.`
4. **Até 10 s depois do cancelamento:** `tstatus $T6` → `refunded`, `tstatus $T5` → `cancelled` e `DB "select status from events where id='$E3'"` → `cancelled`.

### C-02 — Sai da vitrine e da API; compra recusada (XC-F3-F6-01, XC-F4-F6-01, R02, R11)
1. `listed $E3` → `0`. `curl -s $WEB/` não contém `Cancel E3`. `curl -s -o /dev/null -w "%{http_code}" $WEB/events/$E3` → `404`.
2. `apibuy $E3 4000000000000001` → `404` com corpo `{"error":"event_not_available"}`.
3. `webbuy $E3 4000000000000001`, seguido de `DB "select count(*) from tickets where event_id='$E3'"` → `2`, ou seja, nenhum ingresso novo.

### C-03 — Resposta tardia do gateway não muda nada (AC-F6-01, XC-F3-F6-01, R11)
Em `T0 + 45` s: `tstatus $T5` → `cancelled` e `tstatus $T6` → `refunded`. A tabela de jobs do
pg-boss mostra o job de `$T5` concluído:
`DB "select state from pgboss.job where data->>'ticketId'='$T5'"` → `completed`. Isso confirma que
a resposta chegou e foi ignorada.

### C-04 — Check-in no evento cancelado (XC-F5-F6-01, R10)
1. `checkinmsg $E3 $C6` → exatamente `Evento cancelado`.
2. `checkinmsg $E3 ZZZZZZZZ` → exatamente `Ingresso inválido para este evento`.
3. `DB "select checked_in_at from tickets where id='$T6'"` continua nulo.

### C-05 — Painel do evento cancelado (XC-F7-F6-01, R05, R12)
`painel $E3` → exatamente, nesta ordem: `Confirmados: 0`, `Pendentes: 0`, `Check-ins: 0`,
`Vagas disponíveis: 0`, `Receita: R$ 0,00` e `Estornados: 1`, que é o passo 14 do Fluxo do avaliador.

### C-06 — Irreversível: sem edição, sem republicação (AC-F6-02, XC-F2-F6-01)
1. O HTML de `$WEB/organizer/events/$E3` (com `a.jar`) **não** contém `action="/api/organizer/events/$E3"` (edição), `action="/api/organizer/events/$E3/publish"` nem `action="/api/organizer/events/$E3/cancel"`.
2. `edit a.jar $E3 "Mudou" 9 "10,00"` → `303 …?error=event_cancelled`, e o nome continua `Cancel E3`.
3. `publish a.jar $E3` → `303 …?error=event_cancelled`, e o status continua `cancelled`.
4. `cancel a.jar $E3` de novo → `303 …?ok=cancelled`, e nada muda (`DB "select status, count(*) from tickets where event_id='$E3' group by status order by 1"` → `cancelled|1` e `refunded|1`).

### C-07 — Vitrine: "Meus ingressos" e rascunho (AC-F6-01, P1, XC-F3-F6-01)
1. `W=$(create a.jar "Cancel Web" 5 "30,00"); publish a.jar $W; webbuy $W 4000000000000001; sleep 5; webbuy $W 4000000000000003`. Depois, `cancel a.jar $W`.
2. `curl -s -b p.jar $WEB/me/tickets` mostra, na linha de `Cancel Web`, os rótulos `estornado` e `cancelado`. Verificação: `DB "select status from tickets where event_id='$W' order by created_at"` → `refunded` e `cancelled`, e o HTML contém os dois rótulos.
3. Rascunho (P1): `D=$(create a.jar "Cancel Rascunho" 3 10); cancel a.jar $D` → `ok=cancelled`, e `DB "select status from events where id='$D'"` → `cancelled`. Em seguida, `publish a.jar $D` → `error=event_cancelled`.
4. Sem confirmação: `X=$(create a.jar "Sem confirmar" 3 10); curl -s -o /dev/null -w "%{redirect_url}" -b a.jar -X POST $WEB/api/organizer/events/$X/cancel` → `…?error=confirm_required`. A página mostra `Confirme o cancelamento marcando a caixa`, e o status continua `draft`.

### C-08 — Cancelamento concorrente com compras (AC-F6-03, R07, R11)
Para cada uma de **3 rodadas**, num evento novo publicado com lotação 20 (`K`):
```bash
( seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" -X POST "$API/api/partner/events/$K/purchases" \
    -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
    -d '{"buyerEmail":"c{}@example.com","cardNumber":"4000000000000001"}' > codes.txt ) &
sleep 0.05; cancel a.jar $K; wait; sort codes.txt | uniq -c
```
- Os códigos HTTP são só `202`, `404` ou `409`.
- `DB "select count(*) from tickets where event_id='$K' and status in ('pending','confirmed')"` → `0`, logo depois e de novo 10 s depois.
- O número de `202` é igual ao número de ingressos do evento, todos `cancelled` ou `refunded`.

### C-09 — Só o dono cancela (AC-F6-04)
`O=$(create a.jar "Cancel posse" 3 10); publish a.jar $O`:
1. `cancel b.jar $O` → `404`. `cancel p.jar $O` → `404`. `cancel /dev/null $O` (visitante) → `303` para `/login…`.
2. Depois dos três, `DB "select status from events where id='$O'"` → `published`. A página `$WEB/organizer/events/$O` com `b.jar` → `404`.

### C-10 — Testes da F6 nos gates
`./scripts/gates.sh npx vitest run tests/cancel --reporter=verbose` → código 0. A saída aprova
testes cujos nomes contêm `AC-F6-01` a `AC-F6-04` e `XC-F2-F6-01`, `XC-F3-F6-01`, `XC-F4-F6-01`,
`XC-F5-F6-01` e `XC-F7-F6-01`. O avaliador **lê** o teste `AC-F6-03` e confirma que ele dispara
compras simultâneas com um cancelamento no meio e afirma que nenhum ingresso termina `pending` ou
`confirmed`.

### C-11 — Gates
`./scripts/gates.sh` → código 0 e `GATES: OK`.

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| AC-F6-01 (R11) | C-01, C-03, C-07, C-10 |
| AC-F6-02 (R11) | C-06, C-07, C-10 |
| AC-F6-03 (R11, R07) | C-08, C-10 |
| AC-F6-04 (R13) | C-09, C-10 |
| XC-F2-F6-01 (R11) | C-06, C-10 |
| XC-F3-F6-01 (R02, R11) | C-02, C-03, C-07, C-10 |
| XC-F4-F6-01 (R02, R11) | C-01, C-02, C-10 |
| XC-F5-F6-01 (R10, R11) | C-04, C-10 |
| XC-F7-F6-01 (R05, R11, R12) | C-05, C-10 |
