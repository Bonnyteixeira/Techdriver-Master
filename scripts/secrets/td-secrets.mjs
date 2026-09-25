#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
//  TechDriver — gestão dos segredos de PRODUÇÃO (gerar, validar, rotacionar,
//  backup cifrado em ≥2 destinos, publicar/puxar de secret manager).
//
//  Este arquivo é versionado; os VALORES nunca são — nenhum comando imprime um
//  segredo (só nomes, idades e hashes truncados para conferência).
//  Node ≥ 18, sem dependências. Roda igual no Windows (notebook) e na VPS.
//
//  Comandos (arquivo padrão: ~/.techdriver-secrets/production.env):
//    init                     gera TODOS os segredos geráveis num arquivo novo
//    completar                gera só os que faltam num arquivo existente
//    status                   nome · origem · idade · política de rotação (sem valores)
//    verificar                regras de produção (tamanho, placeholder, JWTs distintos…)
//    rotacionar NOME [NOME…]  backup cifrado ANTES, gera valor novo, mostra o runbook
//    definir NOME             grava um segredo EXTERNO (Resend, Sentry…) lido do stdin
//    backup                   cifra (AES-256-GCM + scrypt) e grava em TODOS os destinos de
//                             TD_SECRETS_BACKUP_DIRS (mín. 2, separados por ';'), relendo e
//                             conferindo cada cópia
//    restaurar ARQ.tdsec      decifra um backup para --saida (padrão: arquivo padrão)
//    vault-push               publica no Vault/OpenBao (KV v2) e confere lendo de volta
//    vault-pull               baixa do Vault/OpenBao para --saida (na VPS: /opt/techdriver/.env)
//
//  Variáveis:
//    TD_SECRETS_FILE          caminho do arquivo (ou --arquivo)
//    TD_SECRETS_PASSPHRASE    frase-senha do backup (senão, pergunta sem eco no terminal)
//    TD_SECRETS_BACKUP_DIRS   ex.: "D:\\Backups\\td;C:\\Users\\voce\\OneDrive\\td-secrets"
//    VAULT_ADDR VAULT_TOKEN   (+ opcionais VAULT_NAMESPACE, TD_VAULT_MOUNT=secret, TD_VAULT_PATH=techdriver/production)
//
//  Runbook completo de rotação por segredo: doc/SEGREDOS_PRODUCAO.md
// ─────────────────────────────────────────────────────────────────────────────
import { randomBytes, createCipheriv, createDecipheriv, scryptSync, createHash, timingSafeEqual } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';

const b64url = (n) => randomBytes(n).toString('base64url');
const hex = (n) => randomBytes(n).toString('hex');
// Senha de login (seed de admin): precisa passar em assertPasswordPolicy (maiúscula,
// minúscula, dígito, especial) — garante as 4 classes explicitamente.
const senhaForte = () => `Td${b64url(18)}9!`;

// Catálogo: TUDO que produção precisa. `gerar` = o script cria; sem `gerar` =
// segredo externo (vem de um provedor) — `definir NOME`.
const CATALOGO = {
  JWT_SECRET:             { gerar: () => b64url(48), min: 32, rotacaoDias: 180, runbook: 'jwt' },
  JWT_REFRESH_SECRET:     { gerar: () => b64url(48), min: 32, rotacaoDias: 180, runbook: 'jwt' },
  ENCRYPTION_KEY:         { gerar: () => b64url(48), min: 32, rotacaoDias: 365, runbook: 'encryption' },
  POSTGRES_PASSWORD:      { gerar: () => hex(24), min: 32, rotacaoDias: 180, runbook: 'postgres' },
  APP_DB_PASSWORD:        { gerar: () => hex(24), min: 32, rotacaoDias: 180, runbook: 'appdb' },
  REDIS_PASSWORD:         { gerar: () => hex(24), min: 32, rotacaoDias: 180, runbook: 'redis' },
  METRICS_TOKEN:          { gerar: () => hex(32), min: 32, rotacaoDias: 180, runbook: 'metrics' },
  GRAFANA_ADMIN_PASSWORD: { gerar: () => b64url(24), min: 24, rotacaoDias: 180, runbook: 'grafana' },
  ASAAS_WEBHOOK_TOKEN:    { gerar: () => hex(32), min: 32, rotacaoDias: 365, runbook: 'webhook' },
  MASTER_ADMIN_PASSWORD:  { gerar: senhaForte, min: 16, rotacaoDias: null, runbook: 'seed' },
  SUPER_ADMIN_PASSWORD:   { gerar: senhaForte, min: 16, rotacaoDias: null, runbook: 'seed' },
  OFFSITE_CRYPT_PASSWORD: { gerar: () => b64url(36), min: 32, rotacaoDias: null, runbook: 'offsite-crypt' },
  OFFSITE_CRYPT_SALT:     { gerar: () => b64url(36), min: 32, rotacaoDias: null, runbook: 'offsite-crypt' },
  // Externos (valor vem do provedor):
  RESEND_API_KEY:               { min: 10, rotacaoDias: 365, runbook: 'externo' },
  SENTRY_DSN:                   { min: 10, rotacaoDias: null, runbook: 'externo', opcional: true },
  OFFSITE_S3_ACCESS_KEY_ID:     { min: 8, rotacaoDias: 365, runbook: 'offsite-key', opcional: true },
  OFFSITE_S3_SECRET_ACCESS_KEY: { min: 16, rotacaoDias: 365, runbook: 'offsite-key', opcional: true },
  STORAGE_S3_ACCESS_KEY_ID:     { min: 8, rotacaoDias: 365, runbook: 'externo', opcional: true },
  STORAGE_S3_SECRET_ACCESS_KEY: { min: 16, rotacaoDias: 365, runbook: 'externo', opcional: true },
  FCM_PRIVATE_KEY:              { min: 32, rotacaoDias: 365, runbook: 'externo', opcional: true },
  ALERT_WEBHOOK_URL:            { min: 10, rotacaoDias: null, runbook: 'externo', opcional: true },
};

const RUNBOOK = {
  jwt: 'Deslogar todos: trocar no .env → `docker compose … up -d backend` (rolling). Access tokens (15 min) e refresh tokens antigos deixam de valer; usuários fazem login de novo.',
  encryption: 'Gera ENCRYPTION_KEY nova e move a atual para ENCRYPTION_KEY_PREVIOUS (feito por este script). Deploy → rodar backend/scripts/reencrypt-secrets.ts → deploy removendo ENCRYPTION_KEY_PREVIOUS.',
  postgres: '1) `docker compose exec postgres psql -U techdriver -c "ALTER ROLE techdriver PASSWORD \'<novo>\'"` 2) trocar no .env 3) `up -d` em backup, pg_exporter, pgbouncer e backend (migrations usam este papel).',
  appdb: '1) `ALTER ROLE techdriver_app PASSWORD \'<novo>\'` 2) trocar no .env 3) `up -d pgbouncer backend` (rolling).',
  redis: 'Trocar no .env → `up -d redis redis_exporter backend` (sessões de socket reconectam; lockout de login cai para memória por segundos).',
  metrics: 'Trocar no .env → `up -d prometheus backend` (o prometheus regrava /prometheus/metrics-token no boot).',
  grafana: '`docker compose exec grafana grafana-cli admin reset-admin-password <novo>` e trocar no .env.',
  webhook: 'Trocar no painel do Asaas (token do webhook) e no .env ao mesmo tempo → `up -d backend`.',
  seed: 'Só usada no 1º seed. Depois do 1º login, a troca é pela própria conta (Meu Perfil) — rotacionar aqui não muda a senha já gravada no banco.',
  'offsite-crypt': 'NÃO rotacionar em uso (backups antigos só abrem com a senha antiga). Ver doc/OPERACAO_BACKUP_OFFSITE.md §5: novo OFFSITE_S3_PREFIX + senhas novas.',
  'offsite-key': 'Criar chave nova no provedor → `definir` → `up -d backup` → revogar a antiga no provedor.',
  externo: 'Gerar no painel do provedor → `definir NOME` → `up -d` do serviço que usa → revogar a antiga no provedor.',
};

// ── utilidades ───────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const ARQ = flag('--arquivo') || process.env.TD_SECRETS_FILE || path.join(os.homedir(), '.techdriver-secrets', 'production.env');
const SAIDA = flag('--saida');
const [cmd, ...resto] = args;
const META = (arq) => `${arq}.meta.json`;
const sha8 = (v) => createHash('sha256').update(v).digest('hex').slice(0, 8);
const morrer = (m) => { console.error(`✖ ${m}`); process.exit(1); };

function lerEnv(arq) {
  if (!fs.existsSync(arq)) return new Map();
  const m = new Map();
  for (const linha of fs.readFileSync(arq, 'utf8').split(/\r?\n/)) {
    const x = linha.match(/^([A-Z0-9_]+)=(.*)$/);
    if (x) m.set(x[1], x[2]);
  }
  return m;
}
function restringir(arq) {
  try {
    if (process.platform === 'win32') {
      execFileSync('icacls', [arq, '/inheritance:r', '/grant:r', `${os.userInfo().username}:F`], { stdio: 'ignore' });
    } else fs.chmodSync(arq, 0o600);
  } catch { console.warn(`⚠ não consegui restringir permissões de ${arq} — faça manualmente`); }
}
function gravarAtomico(arq, conteudo) {
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  const tmp = `${arq}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, conteudo, { mode: 0o600 });
  fs.renameSync(tmp, arq);
  restringir(arq);
}
function gravarEnv(arq, env) {
  const cab = `# TechDriver — segredos de PRODUÇÃO. NÃO versionar, NÃO colar em chat/issue.\n# Gerenciado por scripts/secrets/td-secrets.mjs — ${new Date().toISOString()}\n`;
  gravarAtomico(arq, cab + [...env].map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
}
function lerMeta(arq) { try { return JSON.parse(fs.readFileSync(META(arq), 'utf8')); } catch { return {}; } }
function gravarMeta(arq, meta) { gravarAtomico(META(arq), JSON.stringify(meta, null, 2)); }

async function frase(confirmar) {
  if (process.env.TD_SECRETS_PASSPHRASE) return process.env.TD_SECRETS_PASSPHRASE;
  if (!process.stdin.isTTY) morrer('defina TD_SECRETS_PASSPHRASE (sem terminal interativo para perguntar)');
  const ler = (p) => new Promise((res) => {
    process.stdout.write(p);
    process.stdin.setRawMode(true); process.stdin.resume();
    let s = '';
    const on = (b) => {
      for (const ch of b.toString('utf8')) {
        if (ch === '\r' || ch === '\n') { process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.off('data', on); process.stdout.write('\n'); return res(s); }
        if (ch === '\u0003') process.exit(130);
        if (ch === '\u007f' || ch === '\b') s = s.slice(0, -1); else s += ch;
      }
    };
    process.stdin.on('data', on);
  });
  const a = await ler('Frase-senha do backup: ');
  if (a.length < 12) morrer('frase-senha com menos de 12 caracteres');
  if (confirmar && (await ler('Confirme: ')) !== a) morrer('frases diferentes');
  return a;
}

// Formato .tdsec: "TDSEC1" | salt(16) | iv(12) | tag(16) | ciphertext — AES-256-GCM,
// chave por scrypt (N=2^17, r=8, p=1). GCM autentica: arquivo alterado ou
// frase errada = erro, nunca lixo silencioso.
const MAGIC = Buffer.from('TDSEC1');
const kdf = (pw, salt) => scryptSync(pw, salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 });
function cifrar(buf, pw) {
  const salt = randomBytes(16), iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', kdf(pw, salt), iv);
  const ct = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), ct]);
}
function decifrar(buf, pw) {
  if (!buf.subarray(0, 6).equals(MAGIC)) throw new Error('não é um arquivo .tdsec');
  const salt = buf.subarray(6, 22), iv = buf.subarray(22, 34), tag = buf.subarray(34, 50);
  const d = createDecipheriv('aes-256-gcm', kdf(pw, salt), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(buf.subarray(50)), d.final()]);
}

async function backup(motivo = 'manual') {
  if (!fs.existsSync(ARQ)) morrer(`arquivo não existe: ${ARQ}`);
  const destinos = [...new Set((process.env.TD_SECRETS_BACKUP_DIRS || '').split(/[;,]/).map((d) => d.trim()).filter(Boolean).map((d) => path.resolve(d)))];
  if (destinos.length < 2) morrer('TD_SECRETS_BACKUP_DIRS precisa de pelo menos 2 destinos DIFERENTES (ex.: disco externo + pasta sincronizada na nuvem)');
  const origem = fs.readFileSync(ARQ);
  const pw = await frase(true);
  const blob = cifrar(origem, pw);
  const nome = `${path.basename(ARQ)}.${new Date().toISOString().replace(/[:.]/g, '-')}.${motivo}.tdsec`;
  const hOrig = createHash('sha256').update(origem).digest();
  for (const d of destinos) {
    fs.mkdirSync(d, { recursive: true });
    const alvo = path.join(d, nome);
    fs.writeFileSync(alvo, blob);
    // Confere a cópia GRAVADA (relê do disco e decifra), não o buffer em memória.
    const volta = decifrar(fs.readFileSync(alvo), pw);
    if (!timingSafeEqual(createHash('sha256').update(volta).digest(), hOrig)) morrer(`cópia em ${d} não confere após gravar`);
    // Retém as 20 mais recentes por destino.
    const antigos = fs.readdirSync(d).filter((f) => f.startsWith(path.basename(ARQ)) && f.endsWith('.tdsec')).sort().slice(0, -20);
    for (const f of antigos) fs.rmSync(path.join(d, f));
    console.log(`✔ backup cifrado e conferido: ${alvo}`);
  }
  return nome;
}

function verificar(env) {
  const problemas = [];
  for (const [nome, spec] of Object.entries(CATALOGO)) {
    const v = env.get(nome);
    if (!v) { if (!spec.opcional) problemas.push(`${nome}: ausente`); continue; }
    if (v.length < spec.min) problemas.push(`${nome}: ${v.length} caracteres (mínimo ${spec.min})`);
    if (/SUBSTITUIR_POR|mude_|changeme|fallback-secret|^secret$/i.test(v)) problemas.push(`${nome}: placeholder/valor de exemplo`);
  }
  if (env.get('JWT_SECRET') && env.get('JWT_SECRET') === env.get('JWT_REFRESH_SECRET')) problemas.push('JWT_SECRET e JWT_REFRESH_SECRET iguais');
  const vistos = new Map();
  for (const nome of Object.keys(CATALOGO)) {
    const v = env.get(nome); if (!v) continue;
    if (vistos.has(v)) problemas.push(`${nome} reutiliza o mesmo valor de ${vistos.get(v)}`);
    vistos.set(v, nome);
  }
  return problemas;
}

async function vault(metodo, corpo) {
  const addr = process.env.VAULT_ADDR, token = process.env.VAULT_TOKEN;
  if (!addr || !token) morrer('defina VAULT_ADDR e VAULT_TOKEN');
  const mount = process.env.TD_VAULT_MOUNT || 'secret', p = process.env.TD_VAULT_PATH || 'techdriver/production';
  const r = await fetch(`${addr.replace(/\/$/, '')}/v1/${mount}/data/${p}`, {
    method: metodo,
    headers: { 'X-Vault-Token': token, 'content-type': 'application/json', ...(process.env.VAULT_NAMESPACE ? { 'X-Vault-Namespace': process.env.VAULT_NAMESPACE } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  if (!r.ok) morrer(`Vault ${metodo} ${mount}/${p} → HTTP ${r.status}`);
  return r.json();
}

// ── comandos ─────────────────────────────────────────────────────────────────
const env = lerEnv(ARQ);
const meta = lerMeta(ARQ);
const agora = new Date().toISOString();

switch (cmd) {
  case 'init':
  case 'completar': {
    if (cmd === 'init' && fs.existsSync(ARQ)) morrer(`${ARQ} já existe — use "completar" (só adiciona o que falta) ou "rotacionar"`);
    if (cmd === 'completar' && !fs.existsSync(ARQ)) morrer(`${ARQ} não existe — use "init"`);
    const novos = [];
    for (const [nome, spec] of Object.entries(CATALOGO)) {
      if (!spec.gerar || env.get(nome)) continue;
      env.set(nome, spec.gerar()); meta[nome] = { origem: 'gerado', rotacionadoEm: agora }; novos.push(nome);
    }
    for (const nome of env.keys()) meta[nome] ??= { origem: CATALOGO[nome]?.gerar ? 'gerado' : 'externo', rotacionadoEm: null };
    gravarEnv(ARQ, env); gravarMeta(ARQ, meta);
    console.log(`✔ ${ARQ}: ${novos.length} segredo(s) gerado(s)${novos.length ? ` — ${novos.join(', ')}` : ''}`);
    const externos = Object.entries(CATALOGO).filter(([n, s]) => !s.gerar && !s.opcional && !env.get(n)).map(([n]) => n);
    if (externos.length) console.log(`ℹ externos ainda a definir (node scripts/secrets/td-secrets.mjs definir NOME): ${externos.join(', ')}`);
    console.log('➜ próximo passo: "backup" (2 destinos) e "vault-push"');
    break;
  }
  case 'status': {
    console.log(`${ARQ}\n`);
    const linhas = Object.entries(CATALOGO).map(([nome, spec]) => {
      const v = env.get(nome);
      const quando = meta[nome]?.rotacionadoEm;
      const dias = quando ? Math.floor((Date.now() - Date.parse(quando)) / 864e5) : null;
      const vencido = spec.rotacaoDias && dias !== null && dias > spec.rotacaoDias;
      return [nome, v ? `definido (sha256 ${sha8(v)}…)` : spec.opcional ? '— (opcional)' : 'AUSENTE', spec.gerar ? 'gerado' : 'externo',
        dias === null ? 'idade ?' : `${dias} d`, spec.rotacaoDias ? `rotacionar a cada ${spec.rotacaoDias} d${vencido ? ' ⚠ VENCIDO' : ''}` : 'sem rotação periódica'];
    });
    for (const l of linhas) console.log(`  ${l[0].padEnd(30)} ${l[1].padEnd(30)} ${l[2].padEnd(8)} ${l[3].padEnd(8)} ${l[4]}`);
    break;
  }
  case 'verificar': {
    const p = verificar(env);
    if (p.length) { p.forEach((x) => console.error(`✖ ${x}`)); process.exit(1); }
    console.log(`✔ ${ARQ}: todas as regras de produção atendidas (${env.size} variáveis). O boot do backend reaplica as suas (production-secrets.ts).`);
    break;
  }
  case 'rotacionar': {
    if (!resto.length) morrer('uso: rotacionar NOME [NOME…]');
    for (const n of resto) if (!CATALOGO[n]?.gerar) morrer(`${n} não é gerável aqui (externo: use "definir ${n}")`);
    await backup('pre-rotacao');
    for (const nome of resto) {
      if (nome === 'ENCRYPTION_KEY' && env.get('ENCRYPTION_KEY')) env.set('ENCRYPTION_KEY_PREVIOUS', env.get('ENCRYPTION_KEY'));
      env.set(nome, CATALOGO[nome].gerar());
      meta[nome] = { origem: 'gerado', rotacionadoEm: agora };
      console.log(`✔ ${nome} rotacionado (sha256 novo ${sha8(env.get(nome))}…)\n  runbook: ${RUNBOOK[CATALOGO[nome].runbook]}`);
    }
    gravarEnv(ARQ, env); gravarMeta(ARQ, meta);
    console.log('➜ agora: "backup" de novo, "vault-push", e aplicar o runbook acima no servidor.');
    break;
  }
  case 'definir': {
    const [nome] = resto;
    if (!nome || !/^[A-Z0-9_]+$/.test(nome)) morrer('uso: definir NOME   (valor pelo stdin: echo "$VALOR" | … ou digitado + Enter)');
    const valor = fs.readFileSync(0, 'utf8').replace(/\r?\n$/, '');
    if (!valor) morrer('valor vazio');
    if (/[\r\n]/.test(valor)) morrer('valor com quebra de linha — para FCM_PRIVATE_KEY use \\n literal');
    env.set(nome, valor); meta[nome] = { origem: CATALOGO[nome]?.gerar ? 'gerado' : 'externo', rotacionadoEm: agora };
    gravarEnv(ARQ, env); gravarMeta(ARQ, meta);
    console.log(`✔ ${nome} definido (sha256 ${sha8(valor)}…)`);
    break;
  }
  case 'backup': await backup(); break;
  case 'restaurar': {
    const [arqBk] = resto;
    if (!arqBk) morrer('uso: restaurar ARQUIVO.tdsec [--saida caminho]');
    const destino = SAIDA || ARQ;
    if (fs.existsSync(destino)) morrer(`${destino} já existe — use --saida para outro caminho (nunca sobrescreve)`);
    const pw = await frase(false);
    let claro;
    try { claro = decifrar(fs.readFileSync(arqBk), pw); } catch { morrer('frase-senha errada ou arquivo corrompido/adulterado (GCM não autenticou)'); }
    gravarAtomico(destino, claro);
    console.log(`✔ restaurado em ${destino} (${lerEnv(destino).size} variáveis)`);
    break;
  }
  case 'vault-push': {
    const p = verificar(env);
    if (p.length) morrer(`recusado — arquivo não passa em "verificar": ${p.join('; ')}`);
    const data = Object.fromEntries(env);
    await vault('POST', { data });
    const volta = (await vault('GET')).data.data;
    const ok = Object.keys(data).every((k) => volta[k] === data[k]) && Object.keys(volta).length === Object.keys(data).length;
    if (!ok) morrer('conteúdo lido do Vault não confere com o enviado');
    console.log(`✔ ${env.size} variáveis publicadas em ${process.env.TD_VAULT_MOUNT || 'secret'}/${process.env.TD_VAULT_PATH || 'techdriver/production'} e conferidas`);
    break;
  }
  case 'vault-pull': {
    const destino = SAIDA || ARQ;
    const data = (await vault('GET')).data.data;
    const m = new Map(Object.entries(data));
    const p = verificar(m);
    if (p.length) morrer(`conteúdo do Vault não passa em "verificar": ${p.join('; ')}`);
    gravarEnv(destino, m);
    console.log(`✔ ${m.size} variáveis gravadas em ${destino} (permissão restrita ao dono)`);
    break;
  }
  default:
    console.log('uso: node scripts/secrets/td-secrets.mjs {init|completar|status|verificar|rotacionar NOME…|definir NOME|backup|restaurar ARQ|vault-push|vault-pull} [--arquivo P] [--saida P]');
    process.exit(cmd ? 2 : 0);
}
