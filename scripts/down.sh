#!/usr/bin/env bash
# Derruba tudo que ./scripts/up.sh iniciou. Os dados persistem no volume.
# Use "./scripts/down.sh --volumes" para apagar também o banco.
set -euo pipefail
cd "$(dirname "$0")/.."

project="${CATRACA_PROJECT:-catraca}"
args=(down --remove-orphans)
if [[ "${1:-}" == "--volumes" ]]; then args+=(--volumes); fi
docker compose -p "$project" "${args[@]}"

# Garante que nenhum resto do ambiente de gates ficou para trás.
docker compose -p "${project}-gates" -f docker-compose.gates.yml down --volumes --remove-orphans >/dev/null 2>&1 || true
echo "Catraca derrubado (projeto ${project})."
