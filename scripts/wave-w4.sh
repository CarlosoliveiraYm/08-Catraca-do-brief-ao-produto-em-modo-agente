#!/usr/bin/env bash
# Wave paralela W4 (F4 ∥ F5): cria os worktrees (se faltarem) e abre uma sessão tmux com
# DUAS sessões independentes do Claude Code, uma por worktree, lado a lado.
# Uso: ./scripts/wave-w4.sh && tmux attach -t catraca-w4
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
SESSION=catraca-w4

command -v tmux >/dev/null || { echo "tmux não encontrado"; exit 1; }
command -v claude >/dev/null || { echo "Claude Code (claude) não encontrado"; exit 1; }

git fetch -q origin main
[[ -d .worktrees/F4 ]] || git worktree add -q .worktrees/F4 -b feat/F4-api-parceiros origin/main
[[ -d .worktrees/F5 ]] || git worktree add -q .worktrees/F5 -b feat/F5-check-in origin/main

prompt() { # F outra pasta branch proj porta
  cat <<P
Você é o agente IMPLEMENTADOR da feature $1 do projeto Catraca, trabalhando no worktree $ROOT/.worktrees/$1 (branch $4), EM PARALELO com outro agente que implementa $2 em outro worktree.

1. Leia AGENTS.md, state.json, docs/prd.md e a pasta $3 (spec.md, plan.md, contract.md). Siga a spec e o plano.
2. Antes de qualquer comando de ambiente: export CATRACA_PROJECT=$5 WEB_PORT=$6 . Nunca rode up, down ou gates sem isso.
3. Commite ao fim de CADA etapa do plano, com mensagens "feat($1): ...". Os commits dos dois agentes precisam se intercalar no tempo.
4. Não toque em arquivos que pertencem à outra feature. Não altere contratos nem relatórios.
5. Ao final: ./scripts/gates.sh verde; verificação com curl dos itens do seu contrato no seu ambiente (http://localhost:$6); state.json só na entrada da $1 (status in_evaluation e branch); commit; git push -u origin $4; derrube o seu ambiente (./scripts/down.sh --volumes com as variáveis exportadas).
6. NÃO abra PR e NÃO avalie a própria feature: a avaliação é feita por outro agente, de contexto vazio.
7. Termine com um resumo do que foi feito e a lista de commits.
P
}

P4="$(prompt F4 F5 docs/features/F4-api-parceiros feat/F4-api-parceiros catraca-f4 3004)"
P5="$(prompt F5 F4 docs/features/F5-check-in feat/F5-check-in catraca-f5 3005)"

tmux has-session -t "$SESSION" 2>/dev/null && { echo "sessão $SESSION já existe: tmux attach -t $SESSION"; exit 0; }
tmux new-session -d -s "$SESSION" -n F4 -c "$ROOT/.worktrees/F4"
tmux send-keys -t "$SESSION:F4" "claude $(printf '%q' "$P4")" C-m
tmux new-window -t "$SESSION" -n F5 -c "$ROOT/.worktrees/F5"
tmux send-keys -t "$SESSION:F5" "claude $(printf '%q' "$P5")" C-m
echo "Sessão tmux '$SESSION' criada com as janelas F4 e F5."
echo "Acompanhe com: tmux attach -t $SESSION   (Ctrl-b n / Ctrl-b p alternam as janelas)"
