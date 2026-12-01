# Plano — F6 Cancelamento

Branch `feat/F6-cancelamento`. Cada etapa termina com `./scripts/gates.sh` verde.

1. `src/lib/events/cancel.ts`: `cancelEvent` com lock e transição atômica. Testes AC-F6-01 e AC-F6-02.
2. Teste de concorrência AC-F6-03: compras simultâneas com cancelamento e resposta tardia do worker.
3. Handler `POST /api/organizer/events/{id}/cancel` com guard, posse e confirmação. Teste AC-F6-04.
4. Seção `#cancelamento` (formulário e estado cancelado) e as mensagens `ok=cancelled` e `confirm_required`.
5. Testes cross-feature XC-F2/F3/F4/F5/F7-F6 com o cancelamento real.
6. Verificação local reproduzindo os passos 12 a 14 do Fluxo do avaliador, com gateway real.
7. `state.json` → `in_evaluation`, push e avaliação independente.
