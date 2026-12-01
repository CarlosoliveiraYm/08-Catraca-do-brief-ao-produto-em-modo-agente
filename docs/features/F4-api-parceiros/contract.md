# Contrato — F4 API de parceiros

Acordo entre implementador e avaliador. O avaliador executa **cada item** e registra a evidência
conforme `docs/evaluation.md`.

**Convenções de leitura:**
- Nomes e valores de cabeçalho HTTP são comparados sem diferenciar maiúsculas e minúsculas, como manda a RFC 9110.
- Um corpo JSON "é exatamente X" quando, depois de interpretado, tem **as mesmas chaves** e os mesmos valores. A ordem das chaves e os espaços não importam.
- Tempos são medidos com `date +%s`.

## Pré-requisitos de ambiente
- Linux ou macOS, Docker com Compose v2, Git, `curl`, `xargs` e **Node.js** (usado só para interpretar JSON).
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
  publish() { curl -s -o /dev/null -b "$1" -X POST "$WEB/api/organizer/events/$2/publish"; }
  # apibuy <eventId> <json> -> corpo e, na última linha, o status HTTP
  apibuy() { curl -s -w "\n%{http_code}\n" -X POST "$API/api/partner/events/$1/purchases" \
    -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d "$2"; }
  card() { echo "{\"buyerEmail\":\"t@example.com\",\"cardNumber\":\"$1\"}"; }
  seats() { curl -s -H "X-Api-Key: $KEY" "$API/api/partner/events" | node -e \
    'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const e=JSON.parse(s).find(x=>x.id===process.argv[1]);console.log(e?e.availableSeats:"ausente")})' "$1"; }
  tstatus() { DB "select status from tickets where id='$1'"; }
  login a.jar organizador.a@catraca.dev; login p.jar participante@catraca.dev
  ```

## Itens verificáveis

### C-01 — Chave obrigatória nas três rotas (AC-F4-01)
Para cada rota, sem o cabeçalho e com `-H "X-Api-Key: errada"`:
- `curl -s -w "\n%{http_code}" $API/api/partner/events`;
- `curl -s -w "\n%{http_code}" -X POST $API/api/partner/events/evt_qualquer/purchases -H "Content-Type: application/json" -d "$(card 4000000000000001)"`;
- `curl -s -w "\n%{http_code}" $API/api/partner/tickets/tkt_qualquer`.

Esperado nos 6 casos: status `401` e corpo exatamente `{"error":"unauthorized"}`. Nenhum ingresso é criado.

### C-02 — Listagem: só eventos à venda, formato fixo (AC-F4-02, XC-F2-F4-01)
1. `E1=$(create a.jar "API C02" 2 "100,00")`, em rascunho. `curl -s -H "X-Api-Key: $KEY" $API/api/partner/events` → `200`, e o corpo **não** contém `$E1`. Além disso, `apibuy $E1 "$(card 4000000000000001)"` → `404 {"error":"event_not_available"}`.
2. `publish a.jar $E1`. O item de `$E1` na listagem é exatamente `{"id":"$E1","name":"API C02","startsAt":"<data>T20:00:00-03:00","priceCents":10000,"availableSeats":2}`, com 5 chaves e `<data>` = a data de `$FUT`. A resposta tem `Content-Type: application/json`.
3. `EC=$(create a.jar "API cancelado" 2 100); publish a.jar $EC; DB "update events set status='cancelled' where id='$EC'"`. Depois disso, `$EC` **não** aparece na listagem. O cancelamento real é da F6; aqui ele é simulado pelo status.

### C-03 — Compra pela API: 202 pendente, ocupa vaga, sem conta vinculada (AC-F4-03, XC-F3-F4-01)
1. `apibuy $E1 "$(card 4000000000000001)"` → `202` com corpo `{"ticketId":"tkt_…","code":"<8 caracteres [A-Z0-9]>","status":"pending"}`, com exatamente 3 chaves.
2. No banco, o ingresso tem `channel = partner`, `user_id` nulo e `buyer_email = t@example.com`.
3. `seats $E1` → `1`, porque o pendente ocupa vaga.

### C-04 — Erros da compra e a ordem entre eles (AC-F4-03)
Anote `N=$(DB "select count(*) from tickets")` antes. Cada caso abaixo responde com o status e o corpo exato indicados:

| Chamada | Esperado |
|---|---|
| `apibuy $E1 "$(card 123)"` | `422 {"error":"invalid_request"}` |
| `apibuy $E1 '{"cardNumber":"4000000000000001"}'` (sem e-mail) | `422 {"error":"invalid_request"}` |
| `apibuy $E1 '{"buyerEmail":"x","cardNumber":"4000000000000001"}'` | `422 {"error":"invalid_request"}` |
| `apibuy $E1 '{"buyerEmail":"t@example.com","cardNumber":4000000000000001}'` (número, não string) | `422 {"error":"invalid_request"}` |
| `apibuy $E1 'isto não é json'` | `422 {"error":"invalid_request"}` |
| `apibuy evt_naoexiste "$(card 4000000000000001)"` | `404 {"error":"event_not_available"}` |
| `apibuy $EC "$(card 4000000000000001)"` (cancelado, do C-02) | `404 {"error":"event_not_available"}` |
| Ordem: `D=$(create a.jar "API rascunho" 2 100); apibuy $D "$(card 123)"` | `422 {"error":"invalid_request"}`, porque o corpo é verificado antes do evento |

Depois, a contagem de ingressos continua `N`.

### C-05 — Sem vaga: 409, e a ordem com o corpo (AC-F4-03, R07)
1. `F=$(create a.jar "API lotado" 1 20); publish a.jar $F; apibuy $F "$(card 4000000000000001)"` → `202`.
2. `apibuy $F "$(card 4000000000000001)"` → `409 {"error":"sold_out"}`.
3. `apibuy $F "$(card 123)"` → `422 {"error":"invalid_request"}`, porque o corpo é verificado antes da vaga.
4. `curl -s -b p.jar $WEB/events/$F` (participante logado na vitrine) contém `Ingressos esgotados` (XC-F3-F4-01).

### C-06 — Consulta de ingresso, de qualquer canal (AC-F4-04)
1. Com `T` = o `ticketId` do C-03: `curl -s -w "\n%{http_code}" -H "X-Api-Key: $KEY" $API/api/partner/tickets/$T` → `200` e um corpo com exatamente as chaves `ticketId`, `code`, `eventId` (= `$E1`), `status` (um dos valores de API) e `checkedIn` (= `false`). Até 5 s depois da compra, o `status` é `confirmed`.
2. Um ingresso comprado **na vitrine**, com `curl -s -o /dev/null -b p.jar -X POST $WEB/api/events/$E1/purchases --data-urlencode cardNumber=4000000000000002` e depois `TV=$(DB "select id from tickets where channel='web' order by created_at desc limit 1")`, também é consultável no mesmo formato. Até 6 s depois, o `status` é `declined`.
3. `curl -s -w "\n%{http_code}" -H "X-Api-Key: $KEY" $API/api/partner/tickets/tkt_naoexiste` → `404 {"error":"ticket_not_found"}`.

### C-07 — Pendente lento segura a vaga; recusa libera (XC-F3-F4-01, R05, R06, R08)
1. `S=$(create a.jar "API lento" 1 30); publish a.jar $S; T0=$(date +%s); apibuy $S "$(card 4000000000000004)"` → `202 pending`. Anote o `ticketId` como `T2`.
2. Imediatamente: `seats $S` → `0`, e `apibuy $S "$(card 4000000000000001)"` → `409 sold_out`.
3. Em `T0 + 25` s: `GET /api/partner/tickets/$T2` → `status` = `pending`.
4. Em `T0 + 42` s: `status` = `declined` e `seats $S` → `1`.
5. `T1=$(date +%s); apibuy $S "$(card 4000000000000001)"` → `202`. Em `T1 + 5` s, o ingresso dessa compra está `confirmed` pela API.

### C-08 — Rajada do brief: exatamente 5×202 e 25×409, em 2 rodadas (AC-F4-05, R07)
Para cada rodada, crie e publique um evento **novo** com lotação 5 (`E4`, depois `E5`) e rode o comando do brief:
```bash
seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" \
  -X POST "$API/api/partner/events/$E4/purchases" \
  -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
  -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c
```
A saída é exatamente `5 202` e `25 409`. `DB "select count(*) from tickets where event_id='$E4'"` → `5`.

### C-09 — Testes da F4 nos gates
`./scripts/gates.sh npx vitest run tests/partner --reporter=verbose` → código 0. A saída aprova
testes cujos nomes contêm `AC-F4-01`, `AC-F4-02`, `AC-F4-03`, `AC-F4-04` e `AC-F4-05`. O
avaliador **lê** `tests/partner/` e confirma que o teste `AC-F4-05` faz 30 chamadas simultâneas ao
**handler da rota** em pelo menos 2 eventos novos com lotação 5, e exige 5×202 e 25×409.

### C-10 — Gates
`./scripts/gates.sh` → código 0 e `GATES: OK`.

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| AC-F4-01 | C-01, C-09 |
| AC-F4-02 (R02, R05) | C-02, C-09 |
| AC-F4-03 (R06) | C-03, C-04, C-05, C-09 |
| AC-F4-04 (R09) | C-06, C-09 |
| AC-F4-05 (R07) | C-08, C-09 |
| XC-F2-F4-01 (R02) | C-02 |
| XC-F3-F4-01 (R05, R06, R07, R08) | C-03, C-05, C-06, C-07 |

O critério de integração **IC-01** (check-in refletido em `checkedIn`) depende da F5, que é
desenvolvida em paralelo. Ele é verificado na `main` depois do merge das duas features, pelo Fluxo
do avaliador. A F4 já devolve o campo `checkedIn` a partir de `checked_in_at`, conforme a spec 2.5.
