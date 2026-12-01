# syntax=docker/dockerfile:1
# Imagem única do Catraca. Estágios:
#   deps    -> instala todas as dependências (base para build e gates)
#   dev     -> código-fonte + devDependencies (usado por ./scripts/gates.sh)
#   build   -> next build
#   runner  -> produção: migrate + seed + next start (usado por ./scripts/up.sh)
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS dev
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
CMD ["npm", "run", "gates:inner"]

FROM dev AS build
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --from=build /app/.next ./.next
COPY --from=build /app/next.config.mjs ./
COPY db ./db
COPY scripts/docker-entrypoint.sh ./scripts/docker-entrypoint.sh
EXPOSE 3000
CMD ["./scripts/docker-entrypoint.sh"]
