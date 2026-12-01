# Plano — F7 Painel

Branch `feat/F7-painel`. Cada etapa termina com `./scripts/gates.sh` verde.

1. `src/lib/dashboard/service.ts`: `getDashboard`, com testes de fixture (AC-F7-01, AC-F7-02 e AC-F7-03).
2. Testes de integração com compras reais na vitrine e na API, gateway e check-in (XC-F3-F7-01, XC-F4-F7-01 e XC-F5-F7-01).
3. Seção `#painel` com os seis itens em string única.
4. Verificação local com `curl`, reproduzindo os passos 5 a 10 do Fluxo do avaliador.
5. `state.json` → `in_evaluation`, push e avaliação independente.
