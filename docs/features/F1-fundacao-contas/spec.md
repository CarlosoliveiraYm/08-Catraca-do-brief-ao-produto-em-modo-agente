# Spec — F1 Fundação e contas

- **PRD:** `docs/prd.md` → F1 (AC-F1-01 … AC-F1-08)
- **Wave:** W1 (sequencial)
- **Consome:** nada
- **Provê:** `F1.harness`, `F1.schema`, `F1.auth`, `F1.seed`, `F1.ui`

## 1. Escopo
O harness, o schema e a seed já estão na `main` (commit `7943b53`) e fazem parte desta feature.
Esta spec acrescenta **contas e sessões**: cadastro de participante, login, logout, papéis e os
guards de acesso que as outras features consomem, além da navegação básica.

Ficam fora: eventos (F2), vitrine e "Meus ingressos" (F3), recuperação de senha e edição de perfil.

## 2. Decisões técnicas

### 2.1 Sessão
- O cookie `catraca_session` guarda um token aleatório de 32 bytes em base64url. Atributos: `HttpOnly`, `SameSite=Lax`, `Path=/` e `Max-Age` de 7 dias. `Secure` fica desligado porque o ambiente é localhost via http.
- O banco guarda **só o hash** SHA-256 do token (`sessions.id`). Assim, um vazamento do banco não entrega sessões válidas.
- A sessão vale enquanto `expires_at > now()`. O logout apaga a linha e expira o cookie.

### 2.2 Senha
- Hash com `bcryptjs`, custo 10. É JS puro, sem build nativo no container.
- O login compara com o hash. Para e-mail inexistente, também roda um `compare` contra um hash fixo, para que o tempo de resposta não revele quais e-mails existem.

### 2.3 Validação (zod)
| Campo | Regra | Mensagem (código → texto) |
|---|---|---|
| nome | 1–100 caracteres após trim | `invalid_name` → **Informe seu nome** |
| e-mail | formato de e-mail, gravado em minúsculas e sem espaços | `invalid_email` → **E-mail inválido** |
| senha | ≥ 8 caracteres | `weak_password` → **A senha precisa ter pelo menos 8 caracteres** |
| e-mail repetido | `users.email` único | `email_taken` → **E-mail já cadastrado** |
| login inválido | e-mail inexistente ou senha errada | `invalid_credentials` → **E-mail ou senha inválidos** |

### 2.4 Rotas
As páginas são Server Components com `<form method="post">` em HTML puro, que funcionam sem
JavaScript e também via `curl`. O processamento fica em route handlers:

| Rota | Tipo | Comportamento |
|---|---|---|
| `GET /signup` | página | formulário com nome, e-mail e senha. **Não há campo de papel.** |
| `POST /api/auth/signup` | handler | sucesso: cria um `participant`, abre a sessão e responde `303 → /`. Erro: `303 → /signup?error=<código>&name=…&email=…` |
| `GET /login` | página | formulário com e-mail, senha e um `next` oculto |
| `POST /api/auth/login` | handler | sucesso: `303 →` `next` (se for seguro) ou o padrão do papel (organizador → `/organizer/events`, participante → `/`). Erro: `303 → /login?error=invalid_credentials` |
| `POST /api/auth/logout` | handler | apaga a sessão, expira o cookie e responde `303 → /` |
| `GET /organizer` | página | guard, depois redireciona para `/organizer/events` |
| `GET /organizer/events` | página | guard, depois lista vazia "Meus eventos" (o conteúdo é da F2) |
| `GET /organizer/[...slug]` | página | guard, depois 404 (garante a R13 em qualquer subcaminho) |

O PRD citava `POST /logout`; a rota passa a ser `POST /api/auth/logout`, e o PRD é corrigido
junto com esta spec. O `next` só é aceito se começar com `/` e não com `//`, para evitar open
redirect.

### 2.5 Guards (`src/lib/auth/guards.ts`), consumidos por F2–F7
- `getCurrentUser(): Promise<User | null>` lê o cookie e busca a sessão com o usuário.
- `requireOrganizer(nextPath)`: sem usuário, `redirect('/login?next=…')` (HTTP 307); usuário participante, `notFound()` (HTTP 404); organizador, devolve o `User`.
- `requireParticipant(nextPath)`: sem usuário, redireciona ao login; usuário organizador, `notFound()`; participante, devolve o `User`.
- A decisão fica numa função pura, testável: `accessDecision(user, role) → 'ok' | 'login' | 'not_found'`.
- **Regra para F2–F7:** toda página ou handler em `/organizer/*` chama o guard **na própria página ou handler**, nunca só no layout, porque o layout não protege handlers e renderiza em paralelo com a página.

### 2.6 Serviço (`src/lib/auth/service.ts`, sem dependência do Next, testável)
`registerParticipant`, `authenticate`, `createSession`, `findUserBySessionToken`, `deleteSession`.

### 2.7 Navegação (layout)
- Visitante: **Entrar** e **Criar conta**.
- Participante: o nome, **Meus ingressos** (link para `/me/tickets`, que a F3 implementa) e **Sair**.
- Organizador: o nome, **Meus eventos** e **Sair**.

O botão **Sair** é um formulário POST.

## 3. Riscos
- `notFound()` e `redirect()` só produzem o status HTTP correto se forem chamados antes de começar o streaming. Por isso os guards rodam no topo das páginas, e não há `loading.tsx` em `/organizer`.
- O layout lê o cookie, então todas as páginas são dinâmicas, o que é aceitável no MVP.
