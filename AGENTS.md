# AGENTS.md — porta de entrada dos agentes

Você está no repositório do **Catraca**, um MVP de venda de ingressos construído por agentes com
SDD (Spec-Driven Development). Leia este arquivo inteiro antes de qualquer ação.

## 1. Comandos (só Docker é necessário)

| O quê | Comando | Resultado esperado |
|---|---|---|
| Subir tudo (migrations + seed) | `./scripts/up.sh` | `WEB=http://localhost:3000`, healthy |
| Derrubar tudo | `./scripts/down.sh` (`--volumes` apaga o banco) | nenhuma porta, nenhum container `catraca-*` |
| Gates (typecheck + lint + testes + build de produção) | `./scripts/gates.sh` | termina com `GATES: OK` e código 0 |
| Um teste específico | `./scripts/gates.sh npx vitest run tests/<arquivo>` | — |
| Logs do app | `docker compose logs -f app` | — |
| SQL no banco do ambiente | `docker compose exec db psql -U catraca -d catraca` | — |

`npm run up|down|gates` são atalhos para os mesmos scripts.

**Ambientes paralelos (worktrees da wave paralela).** Defina um projeto e uma porta próprios em
**todos** os comandos, para não derrubar o ambiente de outro agente:
`export CATRACA_PROJECT=catraca-f4 WEB_PORT=3004` (F4) ou `export CATRACA_PROJECT=catraca-f5 WEB_PORT=3005` (F5).
Sem essas variáveis, o padrão é o projeto `catraca` na porta 3000, que é o que o avaliador usa.

**Credenciais da seed** (senha de todas: `catraca123`): `organizador.a@catraca.dev`,
`organizador.b@catraca.dev` e `participante@catraca.dev`. **Chave de parceiro:** `catraca-parceiro-2026`.

## 2. Mapa dos artefatos

| Artefato | Caminho |
|---|---|
| Regras do brief (R01–R13), rastreadas em critérios | `docs/prd.md` |
| Contrato fixo da API de parceiros | `docs/features/F4-api-parceiros/spec.md` |
| PRD: features, Provides/Consumes, grafo, waves e critérios | `docs/prd.md` |
| Pasta de cada feature: `spec.md`, `plan.md`, `contract.md` e `reports/` | `docs/features/F<n>-<nome>/` |
| Estado do projeto (status e último relatório) | `state.json` |
| Protocolo e modelo do relatório de avaliação | `docs/evaluation.md` |
| Migrations / seed | `db/migrations/*.sql`, `db/seed.mjs` |
| Código | `src/app` (rotas e páginas Next.js), `src/lib` (domínio) |
| Testes (rodam nos gates) | `tests/` |

## 3. Stack
Next.js 15 (App Router, UI e API no mesmo serviço) · TypeScript · PostgreSQL 17 com `pg` puro e SQL
explícito (sem ORM, para que locks e updates condicionais fiquem visíveis) · pg-boss para a resposta
assíncrona do gateway · Vitest · Docker Compose.

## 4. Regras do projeto (obrigatórias)

### Processo
1. **Comece pelo `state.json`**, que diz em que ponto o projeto está. Depois leia `docs/prd.md` e a pasta da sua feature.
2. Uma feature só começa a ser implementada com `spec.md`, `plan.md` e `contract.md` prontos.
3. **Uma feature por branch** (`feat/F<n>-<nome>`), integrada à `main` por PR. Na wave paralela, cada feature fica no seu worktree (`.worktrees/F<n>`).
4. **Quem implementa não avalia.** A avaliação é feita por um agente de contexto vazio, seguindo `docs/evaluation.md`.
   Uma única **sessão orquestradora** dispara as avaliações, abre os PRs e faz os merges. Sessões implementadoras fazem push da branch e **param**: não avaliam, não abrem PR e não fazem merge, nem da própria feature nem da de outra.
5. **Relatórios são imutáveis.** Cada avaliação gera um arquivo **novo** em `reports/`, que nunca é editado depois do commit. Uma reavaliação gera outro arquivo.
6. Atualize o `state.json` ao mudar o status de uma feature e ao gerar um relatório.
7. `./scripts/gates.sh` precisa passar antes de abrir PR e antes de pedir avaliação.
8. Não altere o contrato para fazer um item passar. Se o contrato estiver errado, mude-o num commit separado e explicado, antes da avaliação.

### Domínio (invariantes do PRD, seção 2)
- **INV-1 (R07):** criar ingresso, alterar lotação e cancelar evento acontecem em transação, com a linha do evento travada (`SELECT … FOR UPDATE`) pelo helper único da F2. Nunca conte vagas fora dessa transação para decidir uma venda.
- **INV-2 (R08/R11):** o resultado do gateway só se aplica com `UPDATE tickets … WHERE status = 'pending'`.
- **INV-3 (R03/R12):** o ingresso grava `price_cents` na compra. A receita soma esse campo dos `confirmed`.
- **INV-4 (R13):** toda rota em `/organizer/*` usa `getOwnedEvent`, e evento de outro organizador responde 404 sem dado.
- A vitrine e a API usam **o mesmo** serviço de compra (`F3.purchase`). Nada de regra duplicada por canal.
- Mensagens e rótulos da UI são **exatamente** os do brief (ex.: `Ingressos esgotados`, `Entrada liberada`).
- Nenhuma outra mensagem da UI pode **conter** uma das cinco mensagens do check-in (R10). Ex.: um erro dizendo "Evento cancelado não pode…" contém `Evento cancelado` e quebra o AC-F5-08. O teste `tests/unit/messages-guard.test.ts` verifica isso.
- Texto que mistura rótulo e valor (ex.: `Vagas disponíveis: 2`, `Receita R$ 350,00`) é renderizado como **uma string única** (template literal). No JSX, `Rótulo: {n}` vira `Rótulo: <!-- -->2` no HTML e quebra as verificações textuais.
- O contrato da API de parceiros é fixo (`docs/features/F4-api-parceiros/spec.md`, seção 2). Não mude campos nem códigos.

### Ambiente
- O modo padrão é o gateway simulado com `GATEWAY_DELAY_SCALE=1` (os tempos reais do brief). Só os gates usam escala menor.
- Nenhuma chave real. Variáveis de ambiente novas vão para o `docker-compose.yml` com valor padrão.
- Mudança de schema = nova migration `db/migrations/NNN_nome.sql`. Nunca edite uma migration já mergeada.
- A seed precisa continuar idempotente (os gates testam isso).
