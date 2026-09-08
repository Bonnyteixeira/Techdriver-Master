/* eslint-disable no-console */
/**
 * TECHDRIVER — Mapa de Calor: aprofundamento de escala (1k -> 1M corridas).
 *
 * Mede GET /corridas/heatmap (N=20, sequencial, mesmo método fetch+performance.now()
 * de scripts/audit/gate-ia-insights-v2/medir-carga.ts) para:
 *   - os 3 tenants do gate-ia-insights-v2 (PEQUENO 1k / MEDIO 20k / GRANDE 100k)
 *   - o tenant GIGANTE (500k, depois 1M) seedado por este gate
 *   - o cenário "rede toda" (sem ?tenantId=, via MASTER_ADMIN) contra o banco
 *     inteiro (soma de todos os tenants existentes no momento da medição)
 *
 *   DB creds ficam em scripts/audit/gate-ia-insights-v2/tenants.json e
 *   scripts/audit/mapa-calor-escala-2026-09/creds.json.
 *
 *   API=http://localhost:3001/api/v1 npx ts-node -r tsconfig-paths/register \
 *     scripts/audit/mapa-calor-escala-2026-09/medir-heatmap.ts
 */
import * as fs from 'fs';
import * as path from 'path';
import * as speakeasy from 'speakeasy';

const API = process.env.API || 'http://localhost:3001/api/v1';
const N = 20;

const OLD_TENANTS_FILE = path.join(__dirname, '../gate-ia-insights-v2/tenants.json');
const NEW_CREDS_FILE = path.join(__dirname, 'creds.json');

function percentile(sorted: number[], p: number): number {
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, idx))];
}

// MASTER_ADMIN/SUPER_ADMIN/etc estão em MFA_REQUIRED_ROLES (src/auth/mfa.service.ts)
// — login() devolve mfaSetupRequired na primeira vez (mfaEnabled ainda false).
// Completa o enrollment TOTP (mfa/setup-token -> mfa/verify-setup-token) igual
// o app faria, usando speakeasy pra gerar o código de 6 dígitos a partir do
// secret devolvido. Idempotente: se já tiver MFA ativo, cai no fluxo mfaRequired
// (código TOTP direto), não mfaSetupRequired.
async function login(email: string, password: string, mfaSecretCache?: { get: () => string | undefined; set: (s: string) => void }): Promise<string> {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body: any = await res.json().catch(() => ({}));

  const direct = body?.data?.access_token || body?.access_token;
  if (direct) return direct;

  const data = body?.data ?? body;
  if (data?.mfaSetupRequired && data?.tempToken) {
    const startRes = await fetch(`${API}/auth/mfa/setup-token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tempToken: data.tempToken }),
    });
    const startBody: any = await startRes.json();
    const secret = startBody?.data?.secret || startBody?.secret;
    if (!secret) throw new Error(`mfa/setup-token falhou: ${startRes.status} ${JSON.stringify(startBody)}`);
    const code = speakeasy.totp({ secret, encoding: 'base32' });
    const completeRes = await fetch(`${API}/auth/mfa/verify-setup-token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tempToken: data.tempToken, code }),
    });
    const completeBody: any = await completeRes.json();
    const token = completeBody?.data?.access_token || completeBody?.access_token;
    if (!token) throw new Error(`mfa/verify-setup-token falhou: ${completeRes.status} ${JSON.stringify(completeBody)}`);
    mfaSecretCache?.set(secret);
    return token;
  }

  if (data?.mfaRequired && data?.tempToken) {
    const secret = mfaSecretCache?.get();
    if (!secret) throw new Error('MFA já habilitado mas nenhum secret TOTP em cache — apague o usuário e recrie via admins.ts');
    const code = speakeasy.totp({ secret, encoding: 'base32' });
    const validateRes = await fetch(`${API}/auth/mfa/validate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tempToken: data.tempToken, code }),
    });
    const validateBody: any = await validateRes.json();
    const token = validateBody?.data?.access_token || validateBody?.access_token;
    if (!token) throw new Error(`mfa/validate falhou: ${validateRes.status} ${JSON.stringify(validateBody)}`);
    return token;
  }

  throw new Error(`login falhou: ${res.status} ${JSON.stringify(body)}`);
}

async function measure(pathAndQuery: string, token: string): Promise<{ ms: number; status: number; bytes: number }> {
  const t0 = performance.now();
  const res = await fetch(`${API}${pathAndQuery}`, { headers: { authorization: `Bearer ${token}` } });
  const buf = await res.arrayBuffer();
  const t1 = performance.now();
  return { ms: t1 - t0, status: res.status, bytes: buf.byteLength };
}

type Row = { label: string; volumeCorridas: string; p50: number; p95: number; p99: number; min: number; max: number; errors: number; bytes: number };

async function measureLabel(label: string, volumeCorridas: string, pathAndQuery: string, token: string, rows: Row[]) {
  const timings: number[] = [];
  let errors = 0;
  let lastBytes = 0;
  for (let i = 0; i < N; i++) {
    const { ms, status, bytes } = await measure(pathAndQuery, token);
    if (status !== 200) errors++;
    timings.push(ms);
    lastBytes = bytes;
  }
  timings.sort((a, b) => a - b);
  const row: Row = {
    label,
    volumeCorridas,
    p50: percentile(timings, 50),
    p95: percentile(timings, 95),
    p99: percentile(timings, 99),
    min: timings[0],
    max: timings[timings.length - 1],
    errors,
    bytes: lastBytes,
  };
  rows.push(row);
  console.log(
    `  ${label.padEnd(28)} vol=${volumeCorridas.padEnd(10)} p50=${row.p50.toFixed(0).padStart(6)}ms  p95=${row.p95.toFixed(0).padStart(6)}ms  p99=${row.p99.toFixed(0).padStart(6)}ms  min=${row.min.toFixed(0)}ms  max=${row.max.toFixed(0)}ms  erros=${errors}  bytes=${row.bytes}`,
  );
}

async function main() {
  const rows: Row[] = [];

  // ---- tenants antigos (gate-ia-insights-v2): PEQUENO/MEDIO/GRANDE ----
  if (fs.existsSync(OLD_TENANTS_FILE)) {
    const old = JSON.parse(fs.readFileSync(OLD_TENANTS_FILE, 'utf-8'));
    const volMap: Record<string, string> = { PEQUENO: '1.000', MEDIO: '20.000', GRANDE: '100.000' };
    for (const [key, t] of Object.entries(old.tenants) as [string, { id: string }][]) {
      const admin = old.admins[key];
      const token = await login(admin.email, admin.password);
      console.log(`=== Tenant ${key} (${volMap[key]} corridas) ===`);
      await measureLabel(`heatmap ${key}`, volMap[key], `/corridas/heatmap?tenantId=${t.id}`, token, rows);
    }
  }

  // ---- tenant GIGANTE (500k -> depois 1M, rodar este script de novo apos +500k) ----
  if (fs.existsSync(NEW_CREDS_FILE)) {
    const creds = JSON.parse(fs.readFileSync(NEW_CREDS_FILE, 'utf-8'));
    const giganteToken = await login(creds.giganteAdmin.email, creds.giganteAdmin.password);

    // conta corridas reais do tenant GIGANTE nesse momento pra rotular certo
    console.log(`=== Tenant GIGANTE (${creds.giganteTenantId}) ===`);
    await measureLabel('heatmap GIGANTE', process.env.GIGANTE_LABEL || '?', `/corridas/heatmap?tenantId=${creds.giganteTenantId}`, giganteToken, rows);

    // ---- rede toda (MASTER_ADMIN, sem tenantId) ----
    const masterToken = await login(creds.master.email, creds.master.password, {
      get: () => creds.master.mfaSecret,
      set: (s: string) => {
        creds.master.mfaSecret = s;
        fs.writeFileSync(NEW_CREDS_FILE, JSON.stringify(creds, null, 2));
      },
    });
    console.log('=== Rede toda (sem tenantId, MASTER_ADMIN) ===');
    await measureLabel('heatmap REDE TODA', process.env.REDE_LABEL || '?', '/corridas/heatmap', masterToken, rows);
  }

  console.log('\n=== TABELA CONSOLIDADA (ms) ===');
  console.log('label'.padEnd(22) + 'volume'.padEnd(12) + 'p50'.padStart(8) + 'p95'.padStart(8) + 'p99'.padStart(8) + 'min'.padStart(8) + 'max'.padStart(8) + 'erros'.padStart(8));
  for (const r of rows) {
    console.log(
      r.label.padEnd(22) +
        r.volumeCorridas.padEnd(12) +
        r.p50.toFixed(0).padStart(8) +
        r.p95.toFixed(0).padStart(8) +
        r.p99.toFixed(0).padStart(8) +
        r.min.toFixed(0).padStart(8) +
        r.max.toFixed(0).padStart(8) +
        String(r.errors).padStart(8),
    );
  }
}

main().catch((e) => {
  console.error('ERRO FATAL:', e);
  process.exit(1);
});
