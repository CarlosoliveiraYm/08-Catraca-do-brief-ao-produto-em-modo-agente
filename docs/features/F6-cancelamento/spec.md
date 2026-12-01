# Spec — F6 Cancelamento

- **PRD:** `docs/prd.md` → F6 (AC-F6-01 … AC-F6-04), XC-F2-F6-01, XC-F3-F6-01, XC-F4-F6-01, XC-F5-F6-01 e XC-F7-F6-01
- **Wave:** W6 (sequencial, a última)
- **Consome:**
  - `F2.events`, `F2.seats` (`lockEvent`), `F2.ownership` e `F2.page` (seção `#cancelamento`);
  - `F3.tickets` e `F3.gateway` (a garantia INV-2: só `pending` muda);
  - F4 (a listagem e a compra filtram `published`);
  - F5 (a regra 2 da R10);
  - F7 (o painel deriva do estado).
- **Provê:** `cancelEvent(organizerId, eventId)` e o cancelamento na página de gestão

## 1. Escopo
O organizador cancela um evento seu. O cancelamento é **irreversível** e, numa única transação,
muda o evento e todos os ingressos afetados. A F6 quase não precisa mexer nas outras features,
porque elas já foram construídas sobre o estado (`events.status` e `tickets.status`):

| Feature | Por que já reage ao cancelamento |
|---|---|
| Vitrine e página do evento (F3) | `listEventsOnSale` e `getEventOnSale` só trazem `published` |
| Compra (F3/F4) | `purchaseTicket` devolve `event_not_available` para status ≠ `published`, **sob o mesmo lock** |
| API de parceiros (F4) | a listagem usa `listEventsOnSale`; a consulta de ingresso lê o status atual |
| Gateway (F3) | `applyGatewayResult` só altera ingresso `pending` (INV-2), então a resposta tardia é ignorada |
| Check-in (F5) | a regra 2 lê `events.status` |
| Painel (F7) | os números saem do estado; `availableSeats` dá 0 em evento cancelado |
| Edição e publicação (F2) | `updateEvent`/`publishEvent` já rejeitam `cancelled` |

O trabalho da F6 é fazer a transição de estado **certa e atômica**, além de **provar** cada um
desses encontros com o cancelamento real (os critérios cross-feature).

## 2. Decisões técnicas

### 2.1 `cancelEvent` (`src/lib/events/cancel.ts`)
```ts
cancelEvent(organizerId, eventId)
  -> null                                   // inexistente ou de outro organizador (R13 -> 404)
   | { ok: true, alreadyCancelled: boolean, refunded: number, cancelled: number }
```
Roda em `withTransaction`:
1. `lockEvent(tx, eventId)`: o **mesmo lock** da compra, da edição e do check-in (INV-1).
2. Evento inexistente ou de outro organizador: `null`.
3. Evento já `cancelled`: `{ ok: true, alreadyCancelled: true }`, sem mudar nada (idempotente).
4. Atualiza o evento (`draft` ou `published`, conforme P1):
   `UPDATE events SET status='cancelled', cancelled_at=now(), updated_at=now()`.
5. Atualiza os ingressos com uma única instrução:
   ```sql
   UPDATE tickets
      SET status = CASE status WHEN 'confirmed' THEN 'refunded' ELSE 'cancelled' END,
          resolved_at = COALESCE(resolved_at, now()), updated_at = now()
    WHERE event_id = $1 AND status IN ('pending', 'confirmed')
   ```

**R11, "em até 10 segundos".** A transição é **síncrona**, dentro da própria requisição de cancelar
(P8). Quando a página volta, os ingressos já estão `refunded` ou `cancelled`.

**Concorrência com compras.** Como a compra também trava o evento:
- uma compra que comitou antes do cancelamento tem o ingresso transicionado por ele;
- uma compra que pega o lock depois vê `cancelled` e responde `event_not_available`.

Não existe janela em que um ingresso `pending` ou `confirmed` sobreviva ao cancelamento (AC-F6-03).

**Resposta tardia do gateway.** O job continua na fila e roda no horário. O `UPDATE … WHERE
status = 'pending'` não encontra a linha, porque ela já está `cancelled` ou `refunded`, então
nada muda (INV-2).

### 2.2 Rota e tela
| Rota | Comportamento |
|---|---|
| `POST /api/organizer/events/{id}/cancel` (campo `confirm=yes`) | `authorizeOrganizerRequest` e `findOwnedEvent` (outro organizador recebe 404). Sem `confirm=yes`: `303 → …/{id}?error=confirm_required`. Com ele: `cancelEvent`, depois `303 → …/{id}?ok=cancelled` |
| Seção `#cancelamento` | Evento não cancelado: um formulário com a caixa obrigatória **Confirmo o cancelamento (irreversível)** (`name="confirm" value="yes"`) e o botão **Cancelar evento**. Evento cancelado: o texto **Este evento foi cancelado. O cancelamento é irreversível.**, sem formulário. |

- **Mensagens novas:**
  - `ok=cancelled`: **Cancelamento realizado**;
  - `error=confirm_required`: **Confirme o cancelamento marcando a caixa**.

  Os textos evitam de propósito a frase exata `Evento cancelado`, que é a mensagem do check-in (R10). Assim, a página de um evento cancelado só contém `Evento cancelado` quando essa é a resposta do check-in, e os contratos da F5 continuam valendo.
- A página de gestão de um evento cancelado já não mostra a edição (F2) nem o botão Publicar (só aparece em rascunho). Continua com o check-in (F5) e o painel (F7).

## 3. Testes (gates), com nomes contendo o ID do critério
- `AC-F6-01`: as transições de publicado e de rascunho; contagens de `refunded`/`cancelled`; `declined` não muda; cancelar de novo é no-op.
- `AC-F6-02`: depois do cancelamento, edição e publicação são rejeitadas.
- `AC-F6-03`: 30 compras simultâneas com um cancelamento no meio, em várias rodadas. No fim, não há nenhum `pending` nem `confirmed`, e toda compra resultou em ingresso transicionado ou em `event_not_available`/`sold_out`. Também a resposta tardia do worker real não altera ingresso cancelado.
- `AC-F6-04`: o handler chamado por outro organizador devolve 404 e não altera nada.
- `XC-*-F6-*`: vitrine/catálogo, API (handlers), check-in e painel depois do cancelamento real.

## 4. Prova de mutação do teste AC-F6-03
- **Sem `lockEvent`, mas com a ordem atual** (evento primeiro, ingressos depois): o teste **passa**. O próprio `UPDATE events` pega o lock de linha e espera as compras em andamento, e o `UPDATE tickets` seguinte enxerga tudo o que foi comitado. A ordem já protege.
- **Sem `lockEvent` e com a ordem invertida** (ingressos antes do evento): o teste **falha**, com 9 ingressos `pending` sobrevivendo num evento cancelado. É o bug "evento cancelado continuava deixando gente entrar" da primeira tentativa.
- **Conclusão:** o `lockEvent` explícito torna a correção **independente da ordem das instruções** e deixa a regra INV-1 uniforme (compra, edição, check-in e cancelamento usam o mesmo lock). O teste AC-F6-03 detecta a regressão real.
