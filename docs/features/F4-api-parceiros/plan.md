# Plano — F4 API de parceiros

Branch `feat/F4-api-parceiros`, no worktree `.worktrees/F4`. Ambiente próprio:
`export CATRACA_PROJECT=catraca-f4 WEB_PORT=3004`.

**Commite ao fim de cada etapa** (wave paralela: os commits precisam se intercalar no tempo com os da F5).

1. `src/lib/partner/auth.ts` e `http.ts`, com testes unitários da chave (ausente, vazia, errada, certa e env não definida). **Commit.**
2. `GET /api/partner/events`, com teste do formato. **Commit.**
3. `POST /api/partner/events/{id}/purchases`, com testes de 202, 422, 404, 409, da ordem dos erros e da rajada com 30 requisições simultâneas. **Commit.**
4. `GET /api/partner/tickets/{id}`, com testes do formato, do ingresso vindo da vitrine e do 404. **Commit.**
5. Verificação manual com `curl` no ambiente `catraca-f4` (porta 3004), seguindo o contrato. `./scripts/gates.sh` verde.
6. `state.json`: F4 → `in_evaluation`, com a branch preenchida. **Commit e `git push -u origin feat/F4-api-parceiros`.** Não abra PR e não avalie: isso é com a sessão orquestradora.
