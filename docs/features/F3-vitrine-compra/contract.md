# Contrato — F3 Vitrine, compra e gateway

Acordo entre implementador e avaliador. O avaliador executa **cada item** e registra a evidência
conforme `docs/evaluation.md`.

**Convenções de leitura:**
- Nomes e valores de cabeçalho HTTP são comparados **sem diferenciar maiúsculas e minúsculas**, como manda a RFC 9110.
- Textos de página são comparados **exatamente**.
- "Contém X" significa que `X` aparece no HTML da resposta.
- Tempos são medidos com `date +%s` (resolução de 1 s). Por isso, uma janela "em até 5 s" é verificada consultando o banco **no segundo 5** depois da compra.

## Pré-requisitos de ambiente
- Linux ou macOS, Docker com Compose v2, Git, `curl`, `xargs` e `date`.
- No clone do commit avaliado: `./scripts/down.sh --volumes && ./scripts/up.sh`. É o **modo padrão**, com atrasos reais do gateway.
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
  edit() { curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" -b "$1" -X POST "$WEB/api/organizer/events/$2" \
    --data-urlencode "name=$3" --data-urlencode "startsAt=$FUT" --data-urlencode "venue=Bar do Teste" \
    --data-urlencode "capacity=$4" --data-urlencode "price=$5"; }
  publish() { curl -s -o /dev/null -b "$1" -X POST "$WEB/api/organizer/events/$2/publish"; }
  # buy <jar> <eventId> <cartão> -> "<status> <redirect_url> <tempo_total_s>"
  buy() { curl -s -o /dev/null -w "%{http_code} %{redirect_url} %{time_total}\n" -b "$1" -X POST \
    "$WEB/api/events/$2/purchases" --data-urlencode "cardNumber=$3"; }
  tstatus() { DB "select status from tickets where id='$1'"; }
  last_ticket() { DB "select id from tickets where event_id='$1' order by created_at desc limit 1"; }
  login a.jar organizador.a@catraca.dev; login p.jar participante@catraca.dev
  ```

## Itens verificáveis

### C-01 — Vitrine mostra só eventos publicados; rascunho não vende (AC-F3-01, XC-F2-F3-01)
1. `E=$(create a.jar "Show C01" 2 "100,00")`. O evento ainda é rascunho.
2. `curl -s $WEB/` (visitante) **não** contém `Show C01`. `curl -s -o /dev/null -w "%{http_code}" $WEB/events/$E` → `404`.
3. `buy p.jar $E 4000000000000001` → `303` para `/?error=event_not_available`. Em seguida, `DB "select count(*) from tickets where event_id='$E'"` → `0`. A página `$WEB/?error=event_not_available` contém `Este evento não está à venda`.
4. `publish a.jar $E`. Em seguida, `curl -s $WEB/` contém `Show C01`, `R$ 100,00`, `Vagas disponíveis: 2` e um link para `/events/$E`. `curl -s -o /dev/null -w "%{http_code}" $WEB/events/$E` → `200`.

### C-02 — Compra na vitrine: pendente na hora, confirmada em até 5 s (AC-F3-02, AC-F3-03, AC-F3-08, XC-F1-F3-01)
1. Crie um participante novo pela interface: `curl -s -o /dev/null -c n.jar -X POST $WEB/api/auth/signup --data-urlencode "name=Nova Compradora" --data-urlencode "email=nova+$(date +%s)@example.com" --data-urlencode password=segredo123`.
2. `T0=$(date +%s); buy n.jar $E 4000000000000001`. Espera-se `303`, redirect para `/me/tickets?ok=purchased` e `time_total` < `1.0`.
3. Logo em seguida: `T=$(last_ticket $E); tstatus $T` → `pending`. `curl -s -b n.jar $WEB/me/tickets` contém `Show C01`, `pendente`, `Compra registrada!` (com `?ok=purchased` no endereço) e o código do ingresso (`DB "select code from tickets where id='$T'"`, que tem 8 caracteres `[A-Z0-9]`).
4. Quando `$(date +%s)` = `T0 + 5`: `tstatus $T` → `confirmed`. `curl -s -b n.jar $WEB/me/tickets` contém `confirmado`.
5. `DB "select extract(epoch from resolved_at - created_at) from tickets where id='$T'"` → um valor entre `2` e `5`.
6. Isolamento: `curl -s -b p.jar $WEB/me/tickets`, do participante da seed, **não** contém o código de `$T`.

### C-03 — Visitante e organizador não compram pela vitrine (P7, XC-F1-F3-01)
1. `curl -s $WEB/events/$E` (visitante) contém `Entre para comprar` e **não** contém `name="cardNumber"`.
2. `curl -s -o /dev/null -w "%{http_code} %{redirect_url}" -X POST $WEB/api/events/$E/purchases --data-urlencode cardNumber=4000000000000001` → `303` para `/login?next=…` (o `next` codifica `/events/$E`).
3. `buy a.jar $E 4000000000000001` (organizador) → `404`.
4. Nos três casos, a contagem de ingressos de `$E` não muda.
5. `curl -s $WEB/me/tickets` (visitante) → `307` para `/login…`.

### C-04 — Cartão sem 16 dígitos é rejeitado antes de criar ingresso (AC-F3-04)
Para cada cartão `123`, `40000000000000011` (17 dígitos) e `400000000000000a`:
- `buy p.jar $E <cartão>` → `303` para `/events/$E?error=invalid_card`;
- a página nesse endereço contém `O número do cartão precisa ter 16 dígitos`;
- `DB "select count(*) from tickets"` não muda.

### C-05 — Pendente ocupa vaga; recusa lenta libera a vaga; esgotado (AC-F3-05, AC-F3-06, AC-F3-03, R07, R08)
1. `S=$(create a.jar "Show C05" 1 50); publish a.jar $S; T0=$(date +%s); buy p.jar $S 4000000000000004` → `303 …/me/tickets?ok=purchased`. Depois, `T=$(last_ticket $S)`.
2. Imediatamente:
   - `curl -s -b p.jar $WEB/events/$S` (participante logado) contém `Ingressos esgotados` e **não** contém `name="cardNumber"`;
   - `curl -s $WEB/` contém `Vagas disponíveis: 0`;
   - `buy p.jar $S 4000000000000001` → `303` para `/events/$S?error=sold_out`, cuja página contém `Ingressos esgotados`;
   - a contagem de ingressos de `$S` continua `1`.
3. Em `T0 + 25` s: `tstatus $T` → `pending`, ainda ocupando a vaga.
4. Em `T0 + 42` s: `tstatus $T` → `declined`. `resolved_at − created_at` fica entre `30` e `40`. `curl -s -b p.jar $WEB/events/$S` (participante logado) contém `name="cardNumber"` e não contém `Ingressos esgotados` (a vaga foi liberada).
5. `buy p.jar $S 4000000000000001` → `ok=purchased` (a vaga liberada é vendável).

### C-06 — Demais finais de cartão (AC-F3-03)
Num evento novo com lotação 5 e publicado (`G`), compre em sequência rápida com `p.jar`: `…0002`,
`…0009` (`4000000000000009`) e `…0003`, anotando o id de cada um (`last_ticket $G` depois de cada
compra) e `T0`, a hora da primeira compra.
- Em `T0 + 6` s: o `0002` e o `0009` estão `declined`, e o `0003` está `pending`.
- Em `T0 + 42` s: o `0003` está `confirmed`, com `resolved_at − created_at` entre `30` e `40`.
- Em "Meus ingressos" do participante da seed aparecem `recusado` e `confirmado`.

### C-07 — R07 sob concorrência: exatamente a lotação, nunca mais (AC-F3-07)
1. **Pela vitrine, via HTTP, 3 rodadas.** Para cada rodada, crie e publique um evento novo com lotação 5 (`R`) e rode:
   ```bash
   seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{redirect_url}\n" -b p.jar -X POST \
     "$WEB/api/events/$R/purchases" --data-urlencode cardNumber=4000000000000001 \
     | sed -E 's#.*(ok=purchased|error=sold_out).*#\1#' | sort | uniq -c
   ```
   O resultado esperado é exatamente `5 ok=purchased` e `25 error=sold_out`. Depois, `DB "select count(*) from tickets where event_id='$R'"` → `5`.
2. **Nos gates:** `./scripts/gates.sh npx vitest run tests/tickets --reporter=verbose` → código 0, com um teste cujo nome contém `AC-F3-07` aprovado. O avaliador **lê** esse teste e confirma que ele dispara 30 compras simultâneas em pelo menos 5 eventos novos com lotação 5 e afirma exatamente 5 sucessos e 25 `sold_out` em cada um.

### C-08 — O ingresso guarda o preço vigente na compra (AC-F3-09, XC-F2-F3-03)
1. `P=$(create a.jar "Show C08" 5 "100,00"); publish a.jar $P; buy p.jar $P 4000000000000001`.
2. `edit a.jar $P "Show C08" 5 "150,00"` → `ok=updated`. Depois, `buy p.jar $P 4000000000000001`.
3. `DB "select price_cents from tickets where event_id='$P' order by created_at"` → `10000` e depois `15000`.

### C-09 — Lotação e compras reais (XC-F2-F3-02)
1. `L=$(create a.jar "Show C09" 2 100); publish a.jar $L`, depois `buy p.jar $L 4000000000000001` duas vezes. As 2 vagas ficam ocupadas.
2. `edit a.jar $L "Show C09" 1 100` → `303 …?error=capacity_below_occupied`, e a `capacity` continua `2`.
3. `edit a.jar $L "Show C09" 3 100` → `ok=updated`. `curl -s $WEB/` contém `Vagas disponíveis: 1`, e `curl -s -b p.jar $WEB/events/$L` (participante logado) contém `name="cardNumber"`.
4. `buy p.jar $L 4000000000000001` → `ok=purchased`, e uma 4ª compra → `error=sold_out`.

### C-10 — Resposta do gateway só altera ingresso pendente; modo simulado sem chaves (AC-F3-10, AC-F3-11)
1. `K=$(create a.jar "Show C10" 5 100); publish a.jar $K; T0=$(date +%s); buy p.jar $K 4000000000000003; T=$(last_ticket $K)`. Logo depois: `DB "update tickets set status='cancelled' where id='$T'"`.
2. Em `T0 + 42` s: `tstatus $T` → `cancelled`, porque a resposta tardia do gateway não sobrescreveu.
3. `./scripts/gates.sh npx vitest run tests/gateway --reporter=verbose` → código 0, com um teste cujo nome contém `AC-F3-10` aprovado. O avaliador lê o teste.
4. `docker compose config` mostra, no serviço `app`, `PAYMENT_GATEWAY: simulated` e `GATEWAY_DELAY_SCALE: "1"`, e não há nenhuma variável de chave de gateway de pagamento. O repositório não tem arquivo `.env`.

### C-11 — Gates
`./scripts/gates.sh` → código 0 e `GATES: OK`.

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| AC-F3-01 (R02) | C-01 |
| AC-F3-02 (R06) | C-02 |
| AC-F3-03 (R08) | C-02, C-05, C-06 |
| AC-F3-04 | C-04 |
| AC-F3-05 (R05, R06, R08) | C-05 |
| AC-F3-06 (R07) | C-05 |
| AC-F3-07 (R07) | C-07 |
| AC-F3-08 (R09) | C-02 |
| AC-F3-09 (R03) | C-08 |
| AC-F3-10 (R11) | C-10 |
| AC-F3-11 | C-10 |
| XC-F1-F3-01 (R09) | C-02, C-03 |
| XC-F2-F3-01 (R02) | C-01 |
| XC-F2-F3-02 (R03, R05) | C-09 |
| XC-F2-F3-03 (R03) | C-08 |

Os critérios cross-feature em que a F3 é a **provedora** (XC-F3-F4-01, XC-F3-F5-01, XC-F3-F7-01 e
XC-F3-F6-01) ficam nos contratos das consumidoras.
