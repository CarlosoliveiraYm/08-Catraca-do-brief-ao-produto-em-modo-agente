#!/usr/bin/env bash
# Sobe o Catraca inteiro (Postgres + app) com migrations e seed. Único passo necessário num clone limpo.
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose up -d --build --wait --wait-timeout 300

port="${WEB_PORT:-3000}"
echo
echo "Catraca no ar:"
echo "  WEB = http://localhost:${port}"
echo "  API = http://localhost:${port}   (rotas em /api/partner/...)"
