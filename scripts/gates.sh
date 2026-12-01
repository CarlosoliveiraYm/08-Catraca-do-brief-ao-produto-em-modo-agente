#!/usr/bin/env bash
# Gates do projeto: typecheck + lint + testes automatizados (unitários e de integração com Postgres)
# + build de produção do Next (o mesmo que a imagem do up.sh faz).
# Roda tudo em containers efêmeros; não precisa de Node local e não mexe no ambiente do up.sh.
set -uo pipefail
cd "$(dirname "$0")/.."

# Com CATRACA_PROJECT definido (worktrees em paralelo), cada checkout usa um projeto de gates próprio.
compose=(docker compose -p "${CATRACA_PROJECT:-catraca}-gates" -f docker-compose.gates.yml)
cleanup() { "${compose[@]}" down --volumes --remove-orphans >/dev/null 2>&1 || true; }
trap cleanup EXIT

"${compose[@]}" build gates || exit 1
"${compose[@]}" run --rm gates "$@"
rc=$?

if [[ $rc -eq 0 ]]; then echo "GATES: OK"; else echo "GATES: FALHOU (código $rc)"; fi
exit $rc
