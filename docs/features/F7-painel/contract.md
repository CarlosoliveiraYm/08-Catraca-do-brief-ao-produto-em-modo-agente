# Contrato — F7 Painel

Acordo entre implementador e avaliador. O avaliador executa **cada item** e registra a evidência
conforme `docs/evaluation.md`.

**Convenções de leitura:**
- Nomes e valores de cabeçalho HTTP são comparados sem diferenciar maiúsculas e minúsculas, como manda a RFC 9110.
- "O painel mostra `Confirmados: 3`" significa que o HTML de `/organizer/events/{id}`, aberto com o cookie do dono, contém exatamente a string `Confirmados: 3`. O mesmo vale para os outros cinco números: `Pendentes: N`, `Check-ins: N`, `Vagas disponíveis: N`, `Receita: R$ X,YY` (com espaço comum depois de `R$`) e `Estornados: N`.
- Tempos são medidos com `date +%s`.

## Pré-requisitos de ambiente
- Linux ou macOS, Docker com Compose v2, Git, `curl`, `date` e Node.js (usado para interpretar JSON).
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
  publish() { curl -s -o /dev/null -b "$1" -X POST "$WEB/api/organizer/events/$2/publish"; }
  webbuy() { curl -s -o /dev/null -b p.jar -X POST "$WEB/api/events/$1/purchases" --data-urlencode "cardNumber=$2"; }
  apibuy() { curl -s -X POST "$API/api/partner/events/$1/purchases" -H "X-Api-Key: $KEY" \
    -H "Content-Type: application/json" -d "{\"buyerEmail\":\"painel@example.com\",\"cardNumber\":\"$2\"}"; }
  field() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s)[process.argv[1]]))' "$1"; }
  checkin() { curl -s -o /dev/null -b a.jar -X POST "$WEB/api/organizer/events/$1/checkin" --data-urlencode "code=$2"; }
  # painel <eventId>: as seis linhas do painel, sem repetição (o Next.js repete o texto da página
  # no payload RSC embutido num <script>, então cada linha aparece 2x no HTML bruto)
  painel() { curl -s -b a.jar "$WEB/organizer/events/$1" | grep -oE '(Confirmados|Pendentes|Check-ins|Vagas disponíveis|Estornados): [0-9]+|Receita: R\$ [0-9.]+,[0-9]{2}' | awk '!seen[$0]++'; }
  login a.jar organizador.a@catraca.dev; login b.jar organizador.b@catraca.dev; login p.jar participante@catraca.dev
  ```

## Itens verificáveis

### C-01 — O painel está na página de gestão, com os seis números (AC-F7-01, XC-F2-F7-01)
`E=$(create a.jar "Painel C01" 2 "100,00"); publish a.jar $E; painel $E` → exatamente estas seis
linhas distintas, nesta ordem: `Confirmados: 0`, `Pendentes: 0`, `Check-ins: 0`, `Vagas disponíveis: 2`,
`Receita: R$ 0,00` e `Estornados: 0`. O HTML contém `id="painel"`.

### C-02 — Vendas da vitrine e da API, pendência, recusa e preço vigente (AC-F7-01, AC-F7-02, XC-F3-F7-01, XC-F4-F7-01)
Reproduz os passos 5 a 9 do Fluxo do avaliador sobre `$E`:
1. `webbuy $E 4000000000000001; sleep 5`. A compra é feita na vitrine, que é o canal `web`. O painel mostra `Confirmados: 1`, `Pendentes: 0`, `Vagas disponíveis: 1` e `Receita: R$ 100,00`.
2. `T0=$(date +%s); T2=$(apibuy $E 4000000000000004 | field ticketId)`. A compra é feita pela API, que é o canal `partner`. Imediatamente depois, o painel mostra `Pendentes: 1`, `Vagas disponíveis: 0` e `Receita: R$ 100,00`, porque pendente não entra na receita.
3. Em `T0 + 42` s, `T2` está `declined`, e o painel mostra `Pendentes: 0`, `Vagas disponíveis: 1` e `Receita: R$ 100,00`.
4. `apibuy $E 4000000000000001; sleep 5`. O painel mostra `Confirmados: 2`, `Vagas disponíveis: 0` e `Receita: R$ 200,00`.
5. `edit a.jar $E "Painel C01" 1 "100,00"` → `error=capacity_below_occupied`. Depois, `edit a.jar $E "Painel C01" 3 "150,00"` → `ok=updated`.
6. `apibuy $E 4000000000000001; sleep 5`. O painel mostra **exatamente**: `Confirmados: 3`, `Pendentes: 0`, `Check-ins: 0`, `Vagas disponíveis: 0`, `Receita: R$ 350,00` e `Estornados: 0`.

### C-03 — Check-in conta em Check-ins, não em Confirmados (XC-F5-F7-01)
1. `C1=$(DB "select code from tickets where event_id='$E' and channel='web' and status='confirmed' limit 1"); checkin $E $C1`. O painel mostra `Check-ins: 1` e continua com `Confirmados: 3` e `Receita: R$ 350,00`.
2. `checkin $E $C1` (já utilizado), `checkin $E ZZZZZZZZ` (inválido) e `checkin $E $(DB "select code from tickets where id='$T2'")` (recusado). Depois disso, o painel continua com `Check-ins: 1`.

### C-04 — Estornados nunca entram na receita; evento cancelado (AC-F7-02, AC-F7-03, R05, R12)
O cancelamento real é da F6. Aqui ele é simulado pelos status, como a F6 fará:
1. `X=$(create a.jar "Painel C04" 5 "40,00"); publish a.jar $X`. Depois, `webbuy $X 4000000000000001`, `apibuy $X 4000000000000001` e `apibuy $X 4000000000000003`. Com `sleep 5`, ficam 2 confirmados e 1 pendente. Faça check-in de um confirmado: `checkin $X $(DB "select code from tickets where event_id='$X' and status='confirmed' limit 1")`.
2. Antes do cancelamento, o painel mostra `Confirmados: 2`, `Pendentes: 1`, `Check-ins: 1`, `Vagas disponíveis: 2` e `Receita: R$ 80,00`.
3. `DB "update events set status='cancelled', cancelled_at=now() where id='$X'"`, depois `DB "update tickets set status = case status when 'confirmed' then 'refunded' when 'pending' then 'cancelled' else status end where event_id='$X'"`.
4. Depois disso, o painel mostra **exatamente** `Confirmados: 0`, `Pendentes: 0`, `Check-ins: 0`, `Vagas disponíveis: 0`, `Receita: R$ 0,00` e `Estornados: 2`.

### C-05 — Só o dono vê o painel (AC-F7-04, XC-F2-F7-01)
1. `curl -s -o out.html -w "%{http_code}" -b b.jar $WEB/organizer/events/$E` → `404`. `out.html` **não** contém `Painel C01`, `Receita`, `Confirmados` nem `R$ 350,00`.
2. O mesmo com `p.jar` (participante) → `404`, sem esses textos.
3. Visitante → `307` para `/login…`.

### C-06 — Testes da F7 nos gates
`./scripts/gates.sh npx vitest run tests/dashboard --reporter=verbose` → código 0. A saída aprova
testes cujos nomes contêm `AC-F7-01`, `AC-F7-02`, `AC-F7-03`, `XC-F3-F7-01`, `XC-F4-F7-01` e
`XC-F5-F7-01`. O avaliador **lê** `tests/dashboard/` e confirma que a fixture cobre todos os status
(`pending`, `confirmed`, `declined`, `cancelled` e `refunded`) e preços diferentes por ingresso.

### C-07 — Gates
`./scripts/gates.sh` → código 0 e `GATES: OK`.

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| AC-F7-01 (R12) | C-01, C-02, C-06 |
| AC-F7-02 (R12, R03) | C-02, C-04, C-06 |
| AC-F7-03 (R12) | C-04, C-06 |
| AC-F7-04 (R13) | C-05 |
| XC-F2-F7-01 (R04, R13) | C-01, C-05 |
| XC-F3-F7-01 (R03, R05, R12) | C-02, C-06 |
| XC-F4-F7-01 (R12) | C-02, C-06 |
| XC-F5-F7-01 (R10, R12) | C-03, C-06 |
