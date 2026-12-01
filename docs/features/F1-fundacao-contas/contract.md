# Contrato — F1 Fundação e contas

Acordo entre implementador e avaliador. O avaliador executa **cada item** e registra a evidência
conforme `docs/evaluation.md`.

## Pré-requisitos de ambiente
- Linux ou macOS, Docker com Compose v2, Git, `curl`, `grep`.
- Porta 3000 livre. Se houver outro ambiente do projeto no ar, derrube antes com `./scripts/down.sh --volumes`.
- `WEB=http://localhost:3000`. Senha da seed: `catraca123`.
- Clone limpo para o C-01: `git clone <repo> /tmp/catraca-eval && cd /tmp/catraca-eval && git checkout <commit>`.
- Forma das requisições de formulário (cookie jar por usuário, sem seguir redirect):
  ```bash
  curl -s -i -c a.jar -b a.jar -X POST "$WEB/api/auth/login" \
    --data-urlencode email=organizador.a@catraca.dev --data-urlencode password=catraca123
  ```

## Itens verificáveis

### C-01 — Sobe de um clone limpo, com a seed (AC-F1-01)
No clone limpo: `./scripts/up.sh`, sem nenhum outro passo.
- Espera-se que o comando termine com código 0 e imprima `WEB = http://localhost:3000`.
- `curl -s $WEB/api/health` → `{"ok":true}`.
- O login do organizador A (`POST /api/auth/login`) → `303` com `Location: /organizer/events`.

### C-02 — Derrubar encerra tudo (AC-F1-02)
`./scripts/down.sh`, depois:
- `curl -s -m 3 $WEB/api/health` falha (sem resposta);
- `docker ps --filter label=com.docker.compose.project=catraca -q` não imprime nada;
- `docker ps --filter label=com.docker.compose.project=catraca-gates -q` não imprime nada.

### C-03 — Subir de novo, com a seed idempotente (AC-F1-03)
`./scripts/up.sh` de novo (sem `--volumes` no down anterior):
- termina com código 0;
- `docker compose logs app` mostra `[migrate] nada a aplicar` e `[seed] 3 usuários garantidos`;
- `docker compose exec -T db psql -U catraca -d catraca -tAc "select count(*) from users where email like '%@catraca.dev'"` → `3`;
- o login do organizador A, do organizador B e do participante da seed → `303`.

### C-04 — Gates passam e rodam testes (AC-F1-04)
`./scripts/gates.sh`: código 0, saída com `GATES: OK`, e o Vitest lista arquivos de teste com
`Tests  N passed` (N ≥ 10), incluindo testes de `tests/auth/`.

### C-05 — Cadastro, entrada e saída de participante (AC-F1-05)
Com o cookie jar `p.jar` e um e-mail novo `novo+<timestamp>@example.com`:
1. `POST /api/auth/signup` com `name=Novo Participante`, o e-mail e `password=segredo123` → `303`, `Location: /`, com `Set-Cookie: catraca_session=…; HttpOnly`.
2. `GET /` com o jar → o HTML contém `Novo Participante`, `Meus ingressos` e `Sair`, e **não** contém `Criar conta`.
3. No banco, o usuário existe com `role = participant`.
4. `POST /api/auth/logout` com o jar → `303`, `Location: /`. Em seguida, `GET /` com o jar contém `Entrar` e não contém `Novo Participante`.
5. Um novo login com as mesmas credenciais → `303`, `Location: /`.

### C-06 — Cadastro inválido é rejeitado com mensagem (AC-F1-05)
Cada caso abaixo responde `303` para `/signup?error=<código>…`, e `GET` nessa URL mostra o texto.
Nenhuma linha nova é criada em `users` (contagem antes e depois).

| Entrada | Código | Texto exibido |
|---|---|---|
| o e-mail do C-05 de novo, em MAIÚSCULAS | `email_taken` | `E-mail já cadastrado` |
| `email=nao-e-email` | `invalid_email` | `E-mail inválido` |
| `password=1234567` (7 caracteres) | `weak_password` | `A senha precisa ter pelo menos 8 caracteres` |
| `name=` (vazio) | `invalid_name` | `Informe seu nome` |

### C-07 — Login inválido (AC-F1-05)
`POST /api/auth/login` com a senha errada para `organizador.a@catraca.dev`, e com um e-mail
inexistente → `303` para `/login?error=invalid_credentials`. A página mostra `E-mail ou senha inválidos`
e nenhum cookie de sessão é definido.

### C-08 — Organizador só existe pela seed (AC-F1-06)
1. `GET /signup` não tem campo de papel (o HTML não contém `name="role"`).
2. `POST /api/auth/signup` com um campo extra `role=organizer` cria o usuário com `role = participant` (verificado no banco).
3. O organizador A entra → `303` para `/organizer/events`, e `GET /organizer/events` com o jar → `200`, contendo `Meus eventos` e `Sair`.

### C-09 — Visitante e participante não acessam a área de organizador (AC-F1-07)
1. Visitante (sem cookie): `GET /organizer/events`, `GET /organizer` e `GET /organizer/events/evt_qualquer` → `307`, com `Location` começando em `/login`.
2. Participante da seed logado: as mesmas três URLs → `404`, e o corpo **não** contém `Meus eventos`.
3. `GET /login?next=/organizer/events`, seguido do login do organizador A com `next=/organizer/events` → `303` para `/organizer/events`.
4. Open redirect bloqueado: login com `next=//evil.example` → `Location` **não** aponta para `evil.example`.

### C-10 — Sessão segura (AC-F1-05)
1. O cookie `catraca_session` tem `HttpOnly` e `SameSite=Lax`.
2. O banco não guarda o token em claro: o valor do cookie não aparece em `sessions.id` (`select count(*) from sessions where id = '<valor do cookie>'` → `0`).
3. Depois do logout, reenviar o **valor antigo** do cookie (`-H "Cookie: catraca_session=<antigo>"`) em `GET /organizer/events` → `307` para o login.

### C-11 — AGENTS.md e CLAUDE.md (AC-F1-08)
- `AGENTS.md` contém `./scripts/up.sh`, `./scripts/down.sh`, `./scripts/gates.sh` e um mapa que cita `docs/prd.md`, `docs/features/`, `state.json` e `docs/evaluation.md`.
- `CLAUDE.md` referencia `AGENTS.md`.

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| AC-F1-01 | C-01 |
| AC-F1-02 | C-02 |
| AC-F1-03 | C-03 |
| AC-F1-04 | C-04 |
| AC-F1-05 | C-05, C-06, C-07, C-10 |
| AC-F1-06 | C-08 |
| AC-F1-07 (R13) | C-09 |
| AC-F1-08 | C-11 |

Critérios cross-feature em que a F1 é a **provedora** (XC-F1-F2-01 e XC-F1-F3-01) ficam nos
contratos das consumidoras, F2 e F3, como manda o PRD (seção 7).
