# Protocolo de avaliação independente

## Isolamento
- O avaliador é um **subagente Claude Code novo, de contexto vazio**, disparado pela sessão
  orquestradora. Ele **não** é a sessão nem o subagente que implementou a feature.
- O prompt do avaliador contém só: a feature, o commit a avaliar, o caminho do `contract.md` e este
  protocolo. Ele não recebe resumo, opinião ou histórico do implementador.
- O avaliador não altera código, contrato nem relatórios anteriores. Ele só lê, executa e grava o
  **novo** relatório.

## Passos do avaliador
1. `git checkout <commit>` (ou o worktree da branch, nesse commit) e confirme com `git rev-parse HEAD`.
2. Leia `docs/features/<feature>/contract.md`.
3. Prepare o ambiente conforme os pré-requisitos do contrato (normalmente `./scripts/down.sh --volumes`, seguido de `./scripts/up.sh`).
4. Para **cada item** do contrato, execute a verificação e registre o veredito (`PASSOU`/`FALHOU`) com **evidência literal**: o comando e a saída, a resposta HTTP ou o HTML relevante.
5. Rode `./scripts/gates.sh` e registre o resultado.
6. Grave o relatório em `docs/features/<feature>/reports/<AAAA-MM-DD>-<HHMM>-<commit7>.md`.
7. O veredito final é `APROVADO` somente se todos os itens passaram.

## Modelo do relatório

```markdown
# Relatório de avaliação — <Fx Nome>

- Data: 2026-12-01T15:04:00-03:00
- Commit avaliado: <sha completo> (branch <nome>)
- Ferramenta: Claude Code <versão> (subagente avaliador, contexto vazio)
- Modelo: <id do modelo>
- Contrato: docs/features/<feature>/contract.md @ <sha>
- Veredito final: APROVADO | REPROVADO (n de m itens)

| Item | Critério(s) | Veredito |
|---|---|---|
| C-01 | AC-Fx-01 | PASSOU |

## Evidências
### C-01 — <título>
Comando:
    <comando>
Saída:
    <saída literal, recortada só se for longa>
Veredito: PASSOU

## Gates
<saída final de ./scripts/gates.sh>
```
