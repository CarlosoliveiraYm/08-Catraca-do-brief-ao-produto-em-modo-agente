# Catraca

Venda de ingressos para eventos pequenos (shows em bar, workshops, meetups), construída por agentes
em modo SDD a partir do brief em [`Desafio.md`](./Desafio.md).

> **Estado:** harness e PRD prontos. As features estão sendo implementadas por waves; veja o
> [`state.json`](./state.json).

## Como rodar

**Pré-requisitos:** Linux ou macOS (ou WSL), Docker com Compose v2 e Git. Não é preciso Node local:
tudo roda em container.

| Ação | Comando |
|---|---|
| Subir (build, migrations e seed) | `./scripts/up.sh` |
| Derrubar | `./scripts/down.sh` (com `--volumes` apaga também o banco) |
| Gates (typecheck, lint e testes) | `./scripts/gates.sh` |

A porta pode ser trocada com `WEB_PORT=8080 ./scripts/up.sh`.

## Endereços

| | Endereço |
|---|---|
| Produto (`$WEB`) | http://localhost:3000 |
| API de parceiros (`$API`) | http://localhost:3000 (rotas em `/api/partner/...`) |

## Credenciais

| Conta | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador.a@catraca.dev` | `catraca123` |
| Organizador B | `organizador.b@catraca.dev` | `catraca123` |
| Participante da seed | `participante@catraca.dev` | `catraca123` |
| Chave de parceiro (`$KEY`, cabeçalho `X-Api-Key`) | `catraca-parceiro-2026` | — |

O gateway de pagamento é **simulado** por padrão (nenhuma chave real). O resultado depende do final
do cartão: `0001` aprova, `0002` recusa, `0003` aprova lento, `0004` recusa lento.

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| PRD | [`docs/prd.md`](./docs/prd.md) |
| F1 — Fundação e contas | [`docs/features/F1-fundacao-contas/`](./docs/features/F1-fundacao-contas/) |
| F2 — Eventos do organizador | [`docs/features/F2-eventos/`](./docs/features/F2-eventos/) |
| F3 — Vitrine, compra e gateway | [`docs/features/F3-vitrine-compra/`](./docs/features/F3-vitrine-compra/) |
| F4 — API de parceiros | [`docs/features/F4-api-parceiros/`](./docs/features/F4-api-parceiros/) |
| F5 — Check-in | [`docs/features/F5-check-in/`](./docs/features/F5-check-in/) |
| F6 — Cancelamento | [`docs/features/F6-cancelamento/`](./docs/features/F6-cancelamento/) |
| F7 — Painel | [`docs/features/F7-painel/`](./docs/features/F7-painel/) |
| Arquivo de estado | [`state.json`](./state.json) |
| Porta de entrada dos agentes | [`AGENTS.md`](./AGENTS.md) (o [`CLAUDE.md`](./CLAUDE.md) aponta para ele) |
| Protocolo de avaliação | [`docs/evaluation.md`](./docs/evaluation.md) |

Cada pasta de feature contém `spec.md`, `plan.md`, `contract.md` e `reports/` (relatórios imutáveis).

**PRs da wave paralela (W4: F4 ∥ F5):** _a preencher após o merge._

## Decisões

- **Stack:** Next.js 15 (UI e API num só serviço, o que significa um container a menos e um único processo para subir), TypeScript, PostgreSQL 17 com `pg` e SQL explícito, pg-boss e Vitest. Usar SQL sem ORM deixa à vista os locks e os updates condicionais de que as regras R07 e R11 dependem. O Postgres também serve de fila, então não há outro serviço para operar.
- **R07 sob concorrência:** toda compra roda numa transação que trava a linha do evento (`SELECT … FOR UPDATE`), conta as vagas ocupadas e só então insere o ingresso. As compras no mesmo evento são serializadas no banco, e eventos diferentes não se bloqueiam. A prova é um teste nos gates com 30 compras simultâneas, repetido em vários eventos novos. _Detalhes na spec da F3._
- **Resposta assíncrona do gateway:** a compra responde `pending` e agenda um job no pg-boss com o atraso da tabela do brief. O worker aplica o resultado com `UPDATE … WHERE status='pending'`, então uma resposta tardia não altera ingresso cancelado ou estornado (R11). _Detalhes na spec da F3._
- **Avaliação isolada:** cada feature é avaliada por um subagente Claude Code novo, de contexto vazio, que recebe só o commit e o contrato e grava um relatório novo e imutável. Veja [`docs/evaluation.md`](./docs/evaluation.md).

## Regras de entrega
- Um projeto por repositório, com tudo na branch `main`.
- Os PRs da wave paralela continuam visíveis no GitHub (as branches podem ser apagadas depois do merge).
