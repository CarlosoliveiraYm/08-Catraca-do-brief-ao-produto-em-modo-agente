# Plano — F1 Fundação e contas

Branch: `feat/F1-fundacao-contas`. Cada etapa termina com `./scripts/gates.sh` verde.

1. **Harness, schema e seed:** já feitos na `main` (`7943b53`). Conferir o mapeamento no contrato (C-01 a C-04, C-09).
2. **Serviço de auth** (`src/lib/auth/service.ts`, `src/lib/auth/validation.ts`, `src/lib/ids.ts`):
   - zod para cadastro e login, com os códigos de erro da spec 2.3;
   - `registerParticipant`, `authenticate`, `createSession`, `findUserBySessionToken`, `deleteSession`;
   - testes de integração: cadastro, e-mail duplicado (com maiúsculas e espaços), senha curta, login certo e errado, sessão expirada e logout.
3. **Guards** (`src/lib/auth/guards.ts`, `src/lib/auth/session-cookie.ts`):
   - `accessDecision` puro, com testes unitários para visitante, participante e organizador × os dois papéis;
   - `getCurrentUser`, `requireOrganizer` e `requireParticipant`.
4. **Handlers** `POST /api/auth/{signup,login,logout}`: respostas 303, cookie e `next` seguro (com teste unitário de `safeNext`).
5. **Páginas** `/signup` e `/login` com as mensagens da spec, e layout com a navegação por papel.
6. **Área de organizador:** `/organizer` (redirect), `/organizer/events` (placeholder) e `/organizer/[...slug]` (404), todas com o guard.
7. **PRD:** corrigir a rota de logout no endereço fixo.
8. **Verificação local:** `up.sh`, rodar com `curl` os itens C-05 a C-08 e C-10 do contrato, `down.sh`.
9. Atualizar o `state.json` (`in_evaluation`), commit e push, depois pedir a avaliação independente.
