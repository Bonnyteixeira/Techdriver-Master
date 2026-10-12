# ── Stage 1: build Vite ───────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# URL da API em tempo de build — em Docker o nginx faz o proxy em /api/v1
ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

# Site institucional — botão "Voltar ao Site" da tela de login
ARG VITE_SITE_URL=http://localhost:8080
ENV VITE_SITE_URL=$VITE_SITE_URL

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ── Stage 2: nginx para servir o SPA ──────────────────────────────────────────
FROM nginx:stable-alpine AS production

# copia o build do Vite
COPY --from=builder /app/dist /usr/share/nginx/html

# configuração customizada do nginx
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/health 2>/dev/null || exit 1

CMD ["nginx", "-g", "daemon off;"]
