# Catraca

Venda de ingressos para eventos pequenos (shows em bar, workshops, meetups), construída por agentes
em modo SDD a partir do brief da fundadora (enunciado do desafio do MBA, regras R01–R13), traduzido no
[PRD](./docs/prd.md).

> **Estado:** as 7 features (F1–F7) estão concluídas, avaliadas de forma independente e mergeadas
> na `main`, conforme o [`state.json`](./state.json). Gates: 190 testes automatizados e o build de produção.

## Como rodar

**Pré-requisitos:** Linux ou macOS (ou WSL), Docker com Compose v2 e Git. Não é preciso Node local:
tudo roda em container.

| Ação | Comando |
|---|---|
| Subir (build, migrations e seed) | `./scripts/up.sh` |
| Derrubar | `./scripts/down.sh` (com `--volumes` apaga também o banco) |
| Gates (typecheck, lint, testes e build de produção) | `./scripts/gates.sh` |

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
| **Fluxo do avaliador** (passos 1–18, clone limpo da `main`, agente independente) | [`docs/fluxo-avaliador/2026-12-01-1709-0faba59.md`](./docs/fluxo-avaliador/2026-12-01-1709-0faba59.md): **APROVADO** na `main` final. A execução anterior, [`…1500-51b3d69.md`](./docs/fluxo-avaliador/2026-12-01-1500-51b3d69.md), é anterior à correção do AC-F5-08. |

Cada pasta de feature contém `spec.md`, `plan.md`, `contract.md` e `reports/` (relatórios imutáveis).

| Feature | Wave | PR | Relatório mais recente |
|---|---|---|---|
| F1 Fundação e contas | W1 | [#1](https://github.com/CarlosoliveiraYm/08-Catraca-do-brief-ao-produto-em-modo-agente/pull/1) | [`2026-12-01-1153-3a2495d.md`](./docs/features/F1-fundacao-contas/reports/2026-12-01-1153-3a2495d.md) (o anterior, reprovado no C-07, segue no histórico) |
| F2 Eventos do organizador | W2 | [#2](https://github.com/CarlosoliveiraYm/08-Catraca-do-brief-ao-produto-em-modo-agente/pull/2), [#13](https://github.com/CarlosoliveiraYm/08-Catraca-do-brief-ao-produto-em-modo-agente/pull/13) | [`2026-12-01-1658-7a351e1.md`](./docs/features/F2-eventos/reports/2026-12-01-1658-7a351e1.md) (reavaliada depois da troca de texto do erro `event_cancelled`) |
| F3 Vitrine, compra e gateway | W3 | [#3](https://github.com/CarlosoliveiraYm/08-Catraca-do-brief-ao-produto-em-modo-agente/pull/3) | [`2026-12-01-1224-fbf3b70.md`](./docs/features/F3-vitrine-compra/reports/2026-12-01-1224-fbf3b70.md) |
| F4 API de parceiros | W4 (paralela) | [#6](https://github.com/CarlosoliveiraYm/08-Catraca-do-brief-ao-produto-em-modo-agente/pull/6) | [`2026-12-01-1414-a1e537c.md`](./docs/features/F4-api-parceiros/reports/2026-12-01-1414-a1e537c.md) |
| F5 Check-in | W4 (paralela) | [#5](https://github.com/CarlosoliveiraYm/08-Catraca-do-brief-ao-produto-em-modo-agente/pull/5), [#13](https://github.com/CarlosoliveiraYm/08-Catraca-do-brief-ao-produto-em-modo-agente/pull/13) | [`2026-12-01-1700-7a351e1.md`](./docs/features/F5-check-in/reports/2026-12-01-1700-7a351e1.md) (AC-F5-08: aprovada depois de 4 reprovações, ver spec 2.4–2.5) |
| F7 Painel | W5 | [#9](https://github.com/CarlosoliveiraYm/08-Catraca-do-brief-ao-produto-em-modo-agente/pull/9) | [`2026-12-01-1430-a50d192.md`](./docs/features/F7-painel/reports/2026-12-01-1430-a50d192.md) |
| F6 Cancelamento | W6 | [#10](https://github.com/CarlosoliveiraYm/08-Catraca-do-brief-ao-produto-em-modo-agente/pull/10) | [`2026-12-01-1450-aaa4cbf.md`](./docs/features/F6-cancelamento/reports/2026-12-01-1450-aaa4cbf.md) |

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
- **Cancelamento (R11) sem furo:** `cancelEvent` (`src/lib/events/cancel.ts`) trava o evento com o **mesmo** `lockEvent` da compra. Na mesma transação, o evento vira `cancelled`, os confirmados viram `refunded` e os pendentes viram `cancelled`, de forma síncrona, bem dentro dos 10 s. As outras features reagem ao **estado** e não precisaram mudar:
  - vitrine e API só listam `published`;
  - a compra recusa evento que não está publicado, sob o lock;
  - o check-in lê o status do evento;
  - o painel é derivado dos ingressos;
  - a resposta tardia do gateway só altera ingresso `pending`.

  **Prova de mutação:** sem o lock e com a ordem das instruções invertida, o teste de concorrência AC-F6-03 encontra 9 ingressos `pending` sobrevivendo num evento cancelado, que é o bug da primeira tentativa.
- **Painel sem contadores (R12):** os seis números saem de uma única consulta agregada sobre o estado atual dos ingressos. A receita soma o `price_cents` gravado em cada compra, só dos confirmados. Estorno nunca é receita.
- **Avaliação isolada:**
  - **Quem avalia:** cada feature é avaliada por um **subagente Claude Code novo, de contexto vazio**, disparado pela sessão orquestradora. Ele recebe só o commit, o caminho do contrato e o protocolo ([`docs/evaluation.md`](./docs/evaluation.md)), sem resumo nem opinião do implementador.
  - **Como avalia:** trabalha num clone limpo do commit, roda cada item do contrato com evidência literal e grava um relatório **novo**, com data, commit, ferramenta, modelo e veredito por item. O relatório é commitado sem alteração e nunca é editado. Uma reavaliação gera outro arquivo.
  - **Ciclo de reprovação:** a F1 foi reprovada no C-07, corrigida e reavaliada por um avaliador novo.
  - **Contratos:** quando a checagem do implementador mostrou um erro *do contrato*, ele foi corrigido **antes** da avaliação, em commit separado e explicado. Isso aconteceu na F2, na F3 e na F7, sempre sem afrouxar critério.
  - **Na W4:** as duas features foram implementadas por sessões independentes no tmux.

## Regras de entrega
- Um projeto por repositório, com tudo na branch `main`.
- Os PRs da wave paralela continuam visíveis no GitHub (as branches podem ser apagadas depois do merge).
