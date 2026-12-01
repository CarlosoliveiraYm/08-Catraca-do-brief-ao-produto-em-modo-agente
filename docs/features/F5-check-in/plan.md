# Plano — F5 Check-in

Branch `feat/F5-check-in`, no worktree `.worktrees/F5`. Ambiente próprio:
`export CATRACA_PROJECT=catraca-f5 WEB_PORT=3005`.

**Commite ao fim de cada etapa** (wave paralela: os commits precisam se intercalar no tempo com os da F4).

1. `src/lib/checkin/messages.ts` e `service.ts` (`checkIn` com lock e a ordem da R10), com testes de integração de AC-F5-01 a AC-F5-06, incluindo a concorrência. **Commit.**
2. Handler `POST /api/organizer/events/{id}/checkin`, com guard, posse e redirect, mais o teste AC-F5-07 chamando o handler. **Commit.**
3. Seção `#checkin` (formulário e resultado) e o repasse de `checkin`/`code` em `page.tsx`. **Commit.**
4. Verificação manual com `curl` no ambiente `catraca-f5` (porta 3005), seguindo o contrato. `./scripts/gates.sh` verde.
5. `state.json`: F5 → `in_evaluation`, com a branch preenchida. **Commit e `git push -u origin feat/F5-check-in`.** Não abra PR e não avalie: isso é com a sessão orquestradora.
6. **Correção pós-entrega (AC-F5-08):** migration `002_checkin_attempts.sql`, `src/lib/checkin/attempts.ts`, handler gravando a tentativa e redirecionando com `attempt`, seção exibindo só a tentativa do servidor, mais testes. Nova avaliação independente e novo Fluxo do avaliador na `main`.
