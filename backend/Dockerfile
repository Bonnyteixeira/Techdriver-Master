# ── Stage 1: build ────────────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# Evita travar em rotas IPv6 instáveis ao baixar headers nativos (argon2/node-gyp)
ENV NODE_OPTIONS=--dns-result-order=ipv4first

COPY package*.json ./
RUN apk add --no-cache --virtual .build-deps python3 make g++ \
  && npm ci \
  && apk del .build-deps

COPY . .
RUN npm run build

# ── Stage 2: production ────────────────────────────────────────────────────────
FROM node:20-alpine AS production

WORKDIR /app

ENV NODE_ENV=production
# Evita travar em rotas IPv6 instáveis ao baixar headers nativos (argon2/node-gyp)
ENV NODE_OPTIONS=--dns-result-order=ipv4first

# postgresql-client: pg_isready para o entrypoint aguardar o banco.
# tzdata: sem ele o Alpine só conhece UTC e a env TZ=America/Sao_Paulo
# (docker-compose, Sprint de Hardening do Dashboard — Etapa 5) seria ignorada
# silenciosamente, deixando `new Date()` do Node em UTC.
RUN apk add --no-cache postgresql-client tzdata

# apenas dependências de produção
# python3/make/g++ são necessários temporariamente: o pacote argon2 compila um
# binário nativo via node-gyp (não há prebuild para linux-musl/alpine) e são
# removidos depois do install para manter a imagem final enxuta.
COPY package*.json ./
RUN apk add --no-cache --virtual .build-deps python3 make g++ \
  && npm ci --omit=dev \
  && apk del .build-deps \
  && npm cache clean --force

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
