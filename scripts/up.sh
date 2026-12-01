#!/usr/bin/env bash
# Sobe o Catraca inteiro (Postgres + app) com migrations e seed. Único passo necessário num clone limpo.
set -euo pipefail
cd "$(dirname "$0")/.."

# CATRACA_PROJECT/WEB_PORT só servem para ambientes paralelos (ex.: worktrees da wave paralela).
# O padrão (projeto "catraca", porta 3000) é o que o avaliador usa.
project="${CATRACA_PROJECT:-catraca}"
docker compose -p "$project" up -d --build --wait --wait-timeout 300

port="${WEB_PORT:-3000}"
echo
echo "Catraca no ar (projeto ${project}):"
echo "  WEB = http://localhost:${port}"
echo "  API = http://localhost:${port}   (rotas em /api/partner/...)"
