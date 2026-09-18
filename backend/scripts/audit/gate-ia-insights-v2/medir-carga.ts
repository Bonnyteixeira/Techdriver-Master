/* eslint-disable no-console */
/**
 * TECHDRIVER — Auditoria de Performance/DB do módulo IA & Insights (v2).
 *
 * Mede P50/P95/P99 (N=20 requisições sequenciais por endpoint) dos 5
 * endpoints que `frontend/src/modules/ia-insights/engine/hooks.ts` consome,
 * pros 3 tenants seedados por `seed-carga.ts` (lidos de `tenants.json`).
 *
 *   API=http://localhost:3001/api/v1 npx ts-node -r tsconfig-paths/register \
 *     scripts/audit/gate-ia-insights-v2/medir-carga.ts
 */
import * as fs from 'fs';
import * as path from 'path';

const API = process.env.API || 'http://localhost:3001/api/v1';
const N = 20;
const IN = path.join(__dirname, 'tenants.json');

type TenantsFile = {
  runId: string;
  tenants: Record<string, { id: string; slug: string }>;
  admins: Record<string, { email: string; password: string }>;
};

// TENANT_ADMIN é sempre travado no próprio tenantId do JWT (resolveScope/
// scopedTenantId) — ?tenantId= no query é ignorado, então nem precisa passar.
const ENDPOINTS = (tenantId: string) => [
  { name: 'GET /corridas?limit=500', path: `/corridas?tenantId=${tenantId}&limit=500` },
  { name: 'GET /corridas/stats', path: `/corridas/stats?tenantId=${tenantId}` },
  { name: 'GET /corridas/heatmap', path: `/corridas/heatmap?tenantId=${tenantId}` },
  { name: 'GET /motoristas?limit=500', path: `/motoristas?tenantId=${tenantId}&limit=500` },
  { name: 'GET /passageiros?limit=500', path: `/passageiros?tenantId=${tenantId}&limit=500` },
];

function percentile(sorted: number[], p: number): number {
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, idx))];
}

async function login(email: string, password: string): Promise<string> {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body: any = await res.json().catch(() => ({}));
  const token = body?.data?.access_token || body?.access_token;
  if (!token) throw new Error(`login falhou: ${res.status} ${JSON.stringify(body)}`);
  return token;
}

async function measure(pathAndQuery: string, token: string): Promise<{ ms: number; status: number }> {
  const t0 = performance.now();
  const res = await fetch(`${API}${pathAndQuery}`, { headers: { authorization: `Bearer ${token}` } });
  await res.arrayBuffer(); // consome o body pra medir round-trip completo (não só os headers)
  const t1 = performance.now();
  return { ms: t1 - t0, status: res.status };
}

async function main() {
  const raw: TenantsFile = JSON.parse(fs.readFileSync(IN, 'utf-8'));

  type Row = { tenant: string; endpoint: string; p50: number; p95: number; p99: number; min: number; max: number; errors: number };
  const rows: Row[] = [];

  for (const [key, t] of Object.entries(raw.tenants)) {
    const admin = raw.admins[key];
    const token = await login(admin.email, admin.password);
    console.log(`=== Tenant ${key} (${t.id}) — login TENANT_ADMIN OK ===`);
    for (const ep of ENDPOINTS(t.id)) {
      const timings: number[] = [];
      let errors = 0;
      for (let i = 0; i < N; i++) {
        const { ms, status } = await measure(ep.path, token);
        if (status !== 200) errors++;
        timings.push(ms);
      }
      timings.sort((a, b) => a - b);
      const row: Row = {
        tenant: key,
        endpoint: ep.name,
        p50: percentile(timings, 50),
        p95: percentile(timings, 95),
        p99: percentile(timings, 99),
        min: timings[0],
        max: timings[timings.length - 1],
        errors,
      };
      rows.push(row);
      console.log(
        `  ${ep.name.padEnd(28)} p50=${row.p50.toFixed(0).padStart(6)}ms  p95=${row.p95.toFixed(0).padStart(6)}ms  p99=${row.p99.toFixed(0).padStart(6)}ms  min=${row.min.toFixed(0)}ms  max=${row.max.toFixed(0)}ms  erros=${errors}`,
      );
    }
    console.log('');
  }

  console.log('\n=== TABELA CONSOLIDADA (ms) ===');
  console.log('tenant'.padEnd(10) + 'endpoint'.padEnd(28) + 'p50'.padStart(8) + 'p95'.padStart(8) + 'p99'.padStart(8) + 'erros'.padStart(8));
  for (const r of rows) {
    console.log(
      r.tenant.padEnd(10) +
        r.endpoint.padEnd(28) +
        r.p50.toFixed(0).padStart(8) +
        r.p95.toFixed(0).padStart(8) +
        r.p99.toFixed(0).padStart(8) +
        String(r.errors).padStart(8),
    );
  }

  const acima500 = rows.filter((r) => r.p95 > 500);
  if (acima500.length) {
    console.log('\n>>> P95 acima de 500ms:');
    for (const r of acima500) console.log(`  ${r.tenant} — ${r.endpoint}: p95=${r.p95.toFixed(0)}ms`);
  } else {
    console.log('\n>>> Nenhum endpoint passou de 500ms no P95 em nenhum tenant.');
  }
}

main().catch((e) => {
  console.error('ERRO FATAL:', e);
  process.exit(1);
});
