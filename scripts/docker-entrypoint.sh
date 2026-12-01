#!/bin/sh
# Entrypoint do container "app": migrations -> seed (idempotente) -> servidor.
set -e
node db/migrate.mjs
node db/seed.mjs
exec node_modules/.bin/next start -p "${PORT:-3000}"
