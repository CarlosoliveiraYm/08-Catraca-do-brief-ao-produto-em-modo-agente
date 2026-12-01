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
| Wave paralela W4 (processo e prova) | [`docs/waves/W4.md`](./docs/waves/W4.md) |

Cada pasta de feature contém `spec.md`, `plan.md`, `contract.md` e `reports/` (relatórios imutáveis).

**PRs da wave paralela (W4: F4 ∥ F5):**
- [PR #5 — F5 Check-in](https://github.com/CarlosoliveiraYm/08-Catraca-do-brief-ao-produto-em-modo-agente/pull/5): primeiro commit 15:54:09Z, último 16:28:31Z
- [PR #6 — F4 API de parceiros](https://github.com/CarlosoliveiraYm/08-Catraca-do-brief-ao-produto-em-modo-agente/pull/6): primeiro commit 16:28:14Z, último 16:37:26Z

O processo (worktrees e tmux com duas sessões do Claude Code), a prova dos horários e as lições aprendidas estão em [`docs/waves/W4.md`](./docs/waves/W4.md).

## Decisões

- **Stack:** Next.js 15 (UI e API num só serviço, o que significa um container a menos e um único processo para subir), TypeScript, PostgreSQL 17 com `pg` e SQL explícito, pg-boss e Vitest. Usar SQL sem ORM deixa à vista os locks e os updates condicionais de que as regras R07 e R11 dependem. O Postgres também serve de fila, então não há outro serviço para operar.
- **R07 sob concorrência:** toda compra, da vitrine ou da API, passa pelo mesmo serviço (`purchaseTicket`, em `src/lib/tickets/purchase.ts`). Ele abre uma transação e trava a linha do evento com `SELECT … FOR UPDATE` (`lockEvent`). Com o lock ativo, conta as vagas ocupadas (pendentes + confirmados) e só então insere o ingresso. Compras no mesmo evento são serializadas no banco, e eventos diferentes não se bloqueiam. A edição de lotação (F2) e o cancelamento (F6) usam o **mesmo** lock.
  - **Prova automatizada:** `tests/tickets/concurrency.test.ts` dispara 30 compras simultâneas em 5 eventos novos com lotação 5 e exige exatamente 5 sucessos e 25 `sold_out` em cada um.
  - **Prova de que o teste detecta a falha (mutação):** sem o `FOR UPDATE`, o mesmo teste falha com `{ ok: 16, soldOut: 14 }`, ou seja, 16 ingressos vendidos para 5 lugares.
  - **Contra o produto rodando:** a rajada de 30 `curl` simultâneos resultou em 5/25 em todas as rodadas.
- **Resposta assíncrona do gateway:** a compra responde `pending` na hora. Na **mesma transação** que cria o ingresso, ela enfileira no pg-boss (fila no próprio Postgres) um job com `startAfter` igual ao atraso simulado. Se a compra falhar, o job não existe; se ela comitar, o job existe, então nunca fica ingresso pendente sem resposta.
  - O worker roda no processo do Next (`src/instrumentation.ts`), com polling de 0,5 s. Ele aplica o resultado com `UPDATE … WHERE status = 'pending'`, o que é idempotente e faz uma resposta tardia não alterar ingresso cancelado ou estornado (R11).
  - Os atrasos ficam no início das faixas do brief (2–4 s e 30–38 s), para que o polling não estoure a janela.
  - O atraso é escalável por `GATEWAY_DELAY_SCALE`: 1 no modo padrão, 0,01 só nos gates.
- **Avaliação isolada:** cada feature é avaliada por um subagente Claude Code novo, de contexto vazio, que recebe só o commit e o contrato e grava um relatório novo e imutável. Veja [`docs/evaluation.md`](./docs/evaluation.md).

## Regras de entrega
- Um projeto por repositório, com tudo na branch `main`.
- Os PRs da wave paralela continuam visíveis no GitHub (as branches podem ser apagadas depois do merge).
