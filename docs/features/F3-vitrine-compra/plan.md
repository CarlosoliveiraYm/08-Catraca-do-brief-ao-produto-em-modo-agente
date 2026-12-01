# Plano — F3 Vitrine, compra e gateway

Branch: `feat/F3-vitrine-compra`. Cada etapa termina com `./scripts/gates.sh` verde.

1. **Tipos e consultas de ingresso** (`src/lib/tickets/types.ts`, `queries.ts`): status, rótulos, `getTicket`, `getTicketByCode` e `listUserTickets`.
2. **Gateway simulado** (`src/lib/gateway/simulator.ts`): `simulateGateway` com escala, mais testes unitários.
3. **Fila** (`src/lib/gateway/queue.ts`): o singleton `getBoss()` (start e `createQueue`), `enqueueGatewayResponse(tx, ticketId, decision)` e `applyGatewayResult`.
4. **Compra** (`src/lib/tickets/purchase.ts`): validação, transação com `lockEvent`, `INSERT` e enqueue transacional.
5. **Worker** (`src/lib/gateway/worker.ts`, `src/instrumentation.ts`), com a validação de `PAYMENT_GATEWAY`.
6. **Telas:** vitrine `/`, `/events/{id}`, handler de compra e `/me/tickets`.
7. **Testes de integração e concorrência** (`tests/tickets/*`, `tests/gateway/*`).
8. **Verificação local** no ambiente real (escala 1): tempos dos cartões 0001/0003/0004, rajada de 30 compras pela vitrine, esgotado e liberação de vaga.
9. `state.json` → `in_evaluation`, push e avaliação independente.
