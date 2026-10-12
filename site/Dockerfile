# ── Stage 1: build Vite do site institucional ───────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# Login do Painel (botão "Área do Cliente") — fixado em tempo de build
ARG VITE_PAINEL_URL=http://localhost:3000/login
ENV VITE_PAINEL_URL=$VITE_PAINEL_URL

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ── Stage 2: nginx servindo o SPA ───────────────────────────────
FROM nginx:stable-alpine AS production

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/health 2>/dev/null || exit 1

CMD ["nginx", "-g", "daemon off;"]
