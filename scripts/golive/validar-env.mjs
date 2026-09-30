#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
//  TechDriver — valida o .env de homologação/produção ANTES do deploy.
//
//    node scripts/golive/validar-env.mjs [--arquivo /opt/techdriver/.env] [--perfil homologacao|producao]
//
//  Falha EXPLICITAMENTE (exit 1, lista cada problema) — nunca deixa o deploy
//  seguir com variável obrigatória vazia, placeholder, escape de teste ligado ou
//  RLS desligado. Nenhum valor é impresso (só nomes).
//
//  Perfil: --perfil, ou TD_PERFIL dentro do próprio .env (padrão: producao).
//    homologacao  ambiente de teste SEM usuários reais: exige infraestrutura,
//                 segredos, RLS e backup offsite; dispensa o que só importa
//                 com usuário real (Sentry, alerta externo, storage S3, FCM).
//    producao     tudo de homologação + observabilidade e storage reais.
//
//  Complementa (não substitui) `scripts/secrets/td-secrets.mjs verificar`
//  (força/unicidade de cada segredo) e o boot do backend
//  (backend/src/common/config/production-secrets.ts), que recusa valores
//  públicos conhecidos por hash.
//  Node ≥ 18, sem dependências. Na VPS (sem Node): ver scripts/golive/README.md.
// ─────────────────────────────────────────────────────────────────────────────
import * as fs from 'node:fs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const ARQ = opt('arquivo', '.env');

if (!fs.existsSync(ARQ)) {
  console.error(`✖ ${ARQ} não existe`);
  process.exit(1);
}

const env = new Map();
for (const linha of fs.readFileSync(ARQ, 'utf8').split(/\r?\n/)) {
  const m = linha.match(/^\s*([A-Z0-9_]+)\s*=(.*)$/);
  if (!m) continue;
  let v = m[2].trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  env.set(m[1], v); // última definição vence, como no docker compose
}
const PERFIL = opt('perfil', env.get('TD_PERFIL') || 'producao');
if (!['homologacao', 'producao'].includes(PERFIL)) {
  console.error(`✖ perfil inválido: ${PERFIL} (use homologacao ou producao)`);
  process.exit(1);
}

const problemas = [];
const avisos = [];
const PLACEHOLDER = /SUBSTITUIR_POR|XXXXXXXX|seudominio|SUA_ORG|mude_|changeme|fallback-secret|^secret$|^<.*>$/i;
const v = (k) => env.get(k) ?? '';

// ── Obrigatórias ─────────────────────────────────────────────────────────────
const SEMPRE = {
  // compose recusa sem estas (${VAR:?}) — o erro dele é genérico; aqui sai nomeado
  JWT_SECRET: 'compose/boot', JWT_REFRESH_SECRET: 'compose/boot', ENCRYPTION_KEY: 'compose/boot',
  POSTGRES_PASSWORD: 'compose', REDIS_PASSWORD: 'compose', GRAFANA_ADMIN_PASSWORD: 'compose',
  APP_DB_PASSWORD: 'compose (papel de privilégio mínimo)', METRICS_TOKEN: 'compose (/metrics)',
  // TLS e URLs públicas
  TD_DOMINIOS: 'Caddy (certificado)', TD_TLS: 'Caddy (e-mail ACME)',
  FRONTEND_URL: 'CORS/links', API_PUBLIC_URL: 'links em e-mail/notificação',
  // 1º acesso
  MASTER_ADMIN_EMAIL: 'seed do 1º admin', MASTER_ADMIN_PASSWORD: 'seed do 1º admin',
  // backup offsite (homologação também: sem cópia fora do servidor não há DR)
  OFFSITE_S3_BUCKET: 'backup offsite', OFFSITE_S3_ACCESS_KEY_ID: 'backup offsite',
  OFFSITE_S3_SECRET_ACCESS_KEY: 'backup offsite', OFFSITE_CRYPT_PASSWORD: 'backup offsite (cifra no cliente)',
  OFFSITE_CRYPT_SALT: 'backup offsite (cifra no cliente)',
};
const SO_PRODUCAO = {
  RESEND_API_KEY: 'e-mail transacional (recuperação de senha, convites)', EMAIL_FROM: 'e-mail transacional',
  SENTRY_DSN: 'observabilidade (boot exige em produção)', ALERT_WEBHOOK_URL: 'alertas operacionais',
  VITE_SENTRY_DSN: 'erros do painel', ASAAS_WEBHOOK_TOKEN: 'webhook de pagamento (fail-closed)',
  STORAGE_S3_BUCKET: 'upload de documentos', STORAGE_S3_ACCESS_KEY_ID: 'upload de documentos',
  STORAGE_S3_SECRET_ACCESS_KEY: 'upload de documentos',
  FCM_PROJECT_ID: 'push da Matriz', FCM_CLIENT_EMAIL: 'push da Matriz', FCM_PRIVATE_KEY: 'push da Matriz',
};
const obrig = PERFIL === 'producao' ? { ...SEMPRE, ...SO_PRODUCAO } : SEMPRE;
for (const [k, para] of Object.entries(obrig)) {
  if (!v(k)) problemas.push(`${k}: ausente ou vazia — ${para}`);
}
if (PERFIL === 'homologacao') {
  for (const [k, para] of Object.entries(SO_PRODUCAO)) if (!v(k)) avisos.push(`${k} vazia — ok em homologação, obrigatória em produção (${para})`);
}

// ── Placeholders / valores de exemplo em QUALQUER variável ─────────────────
for (const [k, val] of env) if (val && PLACEHOLDER.test(val)) problemas.push(`${k}: placeholder/valor de exemplo`);

// ── Regras cruzadas ──────────────────────────────────────────────────────────
if (v('JWT_SECRET') && v('JWT_SECRET') === v('JWT_REFRESH_SECRET')) problemas.push('JWT_SECRET e JWT_REFRESH_SECRET iguais');
for (const k of ['JWT_SECRET', 'JWT_REFRESH_SECRET']) if (v(k) && v(k).length < 32) problemas.push(`${k}: menos de 32 caracteres`);
if (v('DB_RLS_ENFORCED') && v('DB_RLS_ENFORCED') !== 'true') {
  problemas.push('DB_RLS_ENFORCED≠true — desliga a Row Level Security (o compose usa true por padrão; remova a linha ou ponha true)');
}
if (v('ALLOW_DEGRADED_OBSERVABILITY') === 'true') {
  (PERFIL === 'producao' ? problemas : avisos).push('ALLOW_DEGRADED_OBSERVABILITY=true — escape de emergência ligado');
}
// Espelha o boot (backend/src/main.ts): sem SENTRY_DSN/METRICS_TOKEN/ALERT_WEBHOOK_URL
// e sem o escape, o backend RECUSA subir — melhor falhar aqui que no meio do deploy.
const obsFaltando = ['SENTRY_DSN', 'METRICS_TOKEN', 'ALERT_WEBHOOK_URL'].filter((k) => !v(k));
if (obsFaltando.length && v('ALLOW_DEGRADED_OBSERVABILITY') !== 'true') {
  problemas.push(`backend não sobe: faltam ${obsFaltando.join(', ')} e ALLOW_DEGRADED_OBSERVABILITY≠true (main.ts)`);
}
for (const k of ['LOGIN_THROTTLE_DISABLE', 'WS_RATE_LIMIT_DISABLE', 'ANALYTICS_CACHE_DISABLE_REDIS', 'DASHBOARD_CACHE_DISABLE_REDIS',
  'HEATMAP_CACHE_DISABLE_REDIS', 'GEOFENCE_CACHE_BUS_DISABLE', 'OFFSITE_ALLOW_PLAINTEXT', 'VITE_DEV_BYPASS_AUTH']) {
  if (v(k) && v(k) !== 'false') problemas.push(`${k} definido — escape de teste/carga que desliga uma proteção; remova`);
}
if (PERFIL === 'producao' && v('RESEND_API_KEY') === 'disabled') problemas.push('RESEND_API_KEY=disabled — sem e-mail não há recuperação de senha');
if (PERFIL === 'producao' && v('STORAGE_PROVIDER') !== 's3') problemas.push('STORAGE_PROVIDER≠s3 — "local" grava upload no banco (só serve para homologação)');
if (v('TD_TLS') === 'internal') problemas.push('TD_TLS=internal — CA interna do Caddy; use o e-mail da conta ACME para Let\'s Encrypt');
const dominios = v('TD_DOMINIOS').split(',').map((d) => d.trim()).filter(Boolean);
if (dominios.includes('localhost')) problemas.push('TD_DOMINIOS contém localhost');
for (const k of ['FRONTEND_URL', 'API_PUBLIC_URL']) {
  const u = v(k);
  if (u && !/^https:\/\//.test(u)) problemas.push(`${k}: precisa ser https://`);
  if (u && dominios.length) {
    const host = u.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!dominios.includes(host)) problemas.push(`${k}: host ${host} não está em TD_DOMINIOS (o Caddy não teria certificado para ele)`);
  }
}
if (v('OFFSITE_S3_BUCKET') && v('OFFSITE_CRYPT_PASSWORD') && v('OFFSITE_CRYPT_PASSWORD') === v('OFFSITE_CRYPT_SALT')) {
  problemas.push('OFFSITE_CRYPT_PASSWORD e OFFSITE_CRYPT_SALT iguais');
}
if (v('FCM_PRIVATE_KEY') && !/BEGIN PRIVATE KEY/.test(v('FCM_PRIVATE_KEY'))) problemas.push('FCM_PRIVATE_KEY: não parece uma chave PEM (use \\n literal nas quebras)');

// ── Resultado ────────────────────────────────────────────────────────────────
for (const a of avisos) console.log(`⚠ ${a}`);
if (problemas.length) {
  for (const p of problemas) console.error(`✖ ${p}`);
  console.error(`\n✖ ${ARQ} (perfil ${PERFIL}): ${problemas.length} problema(s) — deploy BLOQUEADO.`);
  process.exit(1);
}
console.log(`✔ ${ARQ} (perfil ${PERFIL}): ${env.size} variáveis, todas as obrigatórias preenchidas, nenhum placeholder, RLS ligado.`);
