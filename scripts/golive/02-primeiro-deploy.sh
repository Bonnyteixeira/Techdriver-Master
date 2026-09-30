#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Passo 2 — primeiro deploy (1 comando). Depois dele, todo push em main faz o
#  deploy sozinho (.github/workflows/deploy-production.yml) quando os secrets
#  PRODUCTION_* estiverem cadastrados.
#
#    bash scripts/golive/02-primeiro-deploy.sh
#    bash scripts/golive/02-primeiro-deploy.sh --so-validar   # só etapas 1–2, sem servidor
#
#  1. monta o .env final NO SEU COMPUTADOR: .env.production.example (valores não
#     secretos) + domínios/perfil do golive.conf + SECRETS_FILE (td-secrets)
#  2. valida (td-secrets verificar + validar-env.mjs) — FALHA ALTO e para aqui
#  3. envia o .env por SSH (sem arquivo temporário no servidor, umask 077)
#  4. no servidor: valida de novo, build, migrations, seed do 1º admin, sobe tudo
#  5. confere: /health pelo domínio público (TLS real), backup de pé
# ─────────────────────────────────────────────────────────────────────────────
source "$(dirname "$0")/_comum.sh"
if [ "${1:-}" = "--so-validar" ]; then
  carregar_conf PERFIL DOMINIO_PAINEL DOMINIO_API EMAIL_ACME SECRETS_FILE
else
  carregar_conf PERFIL VPS_IP DOMINIO_PAINEL DOMINIO_API EMAIL_ACME CHAVE_DEPLOY SECRETS_FILE
fi

[ -f "$SECRETS_FILE" ] || morrer "$SECRETS_FILE não existe — node scripts/secrets/td-secrets.mjs init"
command -v node >/dev/null || morrer "Node ≥ 18 é necessário neste computador"

passo "Segredos (td-secrets verificar)"
if ! SAIDA=$(node "$RAIZ/scripts/secrets/td-secrets.mjs" verificar --arquivo "$SECRETS_FILE" 2>&1); then
  # Homologação sobe sem e-mail (RESEND_API_KEY ausente → envio desligado no
  # backend). Qualquer OUTRO problema de segredo continua bloqueando.
  RESTO=$(printf '%s\n' "$SAIDA" | grep '✖' | grep -v '✖ RESEND_API_KEY: ausente' || true)
  if [ "$PERFIL" = homologacao ] && [ -z "$RESTO" ]; then
    echo "⚠ RESEND_API_KEY ausente — ok em homologação (e-mails desligados)"
  else
    printf '%s\n' "$SAIDA" >&2; morrer "segredos inválidos"
  fi
else
  printf '%s\n' "$SAIDA"
fi

passo "Montando o .env final (perfil $PERFIL)"
umask 077
FINAL="$(mktemp)"; trap 'rm -f "$FINAL"' EXIT
SITE_URL=""; [ -n "${DOMINIO_SITE:-}" ] && SITE_URL="https://$DOMINIO_SITE"
node - "$RAIZ/.env.production.example" "$SECRETS_FILE" "$FINAL" <<NODE
const fs = require('fs');
const [, , base, segredos, saida] = process.argv;
const ler = (f) => fs.readFileSync(f, 'utf8').split(/\r?\n/).map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=(.*)$/)).filter(Boolean);
const env = new Map();
for (const [, k, v] of ler(base)) env.set(k, v.trim());
const conf = {
  TD_PERFIL: '$PERFIL', TD_DOMINIOS: '$DOMINIO_PAINEL,$DOMINIO_API', TD_TLS: '$EMAIL_ACME',
  FRONTEND_URL: 'https://$DOMINIO_PAINEL', API_PUBLIC_URL: 'https://$DOMINIO_API', WEBSITE_URL: '$SITE_URL',
  DB_RLS_ENFORCED: 'true',
};
for (const [k, v] of Object.entries(conf)) env.set(k, v);
// Homologação: o que é dispensável fica VAZIO (nunca com o placeholder do exemplo).
for (const [k, v] of env) if (/SUBSTITUIR_POR/.test(v)) env.set(k, '');
for (const [, k, v] of ler(segredos)) env.set(k, v.trim()); // segredos vencem
// Homologação sem Sentry/alerta: o boot de produção recusaria subir (main.ts).
// Liga o escape AUDITÁVEL só neste perfil; em produção o validador o proíbe.
const obs = ['SENTRY_DSN', 'METRICS_TOKEN', 'ALERT_WEBHOOK_URL'].filter((k) => !env.get(k));
if ('$PERFIL' === 'homologacao' && obs.length) {
  env.set('ALLOW_DEGRADED_OBSERVABILITY', 'true');
  console.log('⚠ homologação sem ' + obs.join(', ') + ' → ALLOW_DEGRADED_OBSERVABILITY=true (o backend loga aviso alto)');
}
fs.writeFileSync(saida, [...env].map(([k, v]) => \`\${k}=\${v}\`).join('\n') + '\n', { mode: 0o600 });
NODE
node "$RAIZ/scripts/golive/validar-env.mjs" --arquivo "$FINAL" --perfil "$PERFIL"
if [ "${1:-}" = "--so-validar" ]; then ok ".env final válido (nada foi enviado)"; exit 0; fi

passo "Enviando .env para deploy@$VPS_IP:$APP_DIR/.env"
ssh_deploy "umask 077; cat > '$APP_DIR/.env.novo' && mv '$APP_DIR/.env.novo' '$APP_DIR/.env'" < "$FINAL"
ok ".env no servidor (0600)"

passo "Servidor: validar, build, migrations, seed, subir"
ssh_deploy bash -s <<REMOTO
set -euo pipefail
cd '$APP_DIR'
git fetch -q origin '${BRANCH:-main}' && git reset -q --hard 'origin/${BRANCH:-main}'
docker run --rm -v "\$PWD":/w -w /w node:20-alpine node scripts/golive/validar-env.mjs --arquivo .env
C="$COMPOSE_REMOTO"
\$C build
\$C up -d postgres redis
timeout 120 bash -c "until \$C ps postgres --format '{{.Health}}' | grep -q healthy; do sleep 3; done"
\$C run --rm --no-deps backend node ./node_modules/typeorm/cli.js migration:run -d dist/database/typeorm.config.js
\$C run --rm --no-deps backend node dist/database/seeds/run-seeds.js
\$C up -d --remove-orphans
timeout 240 bash -c "until [ \\"\\\$(\$C ps backend --format '{{.Health}}' | grep -c healthy)\\" -ge 1 ]; do sleep 5; done"
ok=0; for i in \$(seq 1 30); do if \$C exec -T backup /scripts/td-backup.sh status; then ok=1; break; fi; sleep 5; done
[ "\$ok" = 1 ] || { echo "✖ backup não ficou de pé"; exit 1; }
\$C ps
REMOTO

passo "Conferência externa (TLS real do Let's Encrypt)"
for i in $(seq 1 24); do
  if curl -fsS "https://$DOMINIO_API/api/v1/health/live" >/dev/null 2>&1; then break; fi; sleep 5
done
curl -fsS "https://$DOMINIO_API/api/v1/health/live" >/dev/null || morrer "https://$DOMINIO_API/api/v1/health/live não respondeu (DNS/TLS/backend)"
curl -fsS -o /dev/null "https://$DOMINIO_PAINEL/" || morrer "https://$DOMINIO_PAINEL/ não respondeu"
ok "API e painel no ar com TLS válido"
echo "Próximos: 03-offsite-ensaio.sh · 04-pins.sh (quando for gerar build de loja) · secrets PRODUCTION_* no GitHub"
