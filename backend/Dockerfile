# ── Stage 1: build ────────────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ── Stage 2: production ────────────────────────────────────────────────────────
FROM node:20-alpine AS production

WORKDIR /app

ENV NODE_ENV=production

# postgresql-client fornece pg_isready para o entrypoint aguardar o banco
RUN apk add --no-cache postgresql-client

# apenas dependências de produção
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# build compilado
COPY --from=builder /app/dist ./dist

# entrypoint
COPY docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x docker-entrypoint.sh

# usuário não-root
RUN addgroup -g 1001 -S nodejs && adduser -S nestjs -u 1001
USER nestjs

EXPOSE 3001

HEALTHCHECK --interval=15s --timeout=5s --start-period=45s --retries=5 \
  CMD wget -qO- http://localhost:3001/api/v1/health 2>/dev/null | grep -q '"status":"ok"' || exit 1

ENTRYPOINT ["./docker-entrypoint.sh"]
