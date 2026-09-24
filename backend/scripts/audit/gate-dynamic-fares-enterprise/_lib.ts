/* eslint-disable no-console */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import * as argon2 from 'argon2';
import * as jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';

export const API = process.env.API || 'http://localhost:3001/api/v1';
// Segredo REAL do container (≠ backend/.env). Passar via:
//   RS=$(docker exec techdriver_backend printenv JWT_SECRET) JWT_SECRET="$RS" npx ts-node ...
export const JWT_SECRET = process.env.JWT_SECRET || 'change-me';
export const METRICS_TOKEN = process.env.METRICS_TOKEN ?? '' // do .env — nunca literal (valor antigo vazou e foi rotacionado);

export const H = (t: string) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });
export const j = async (r: Response) => ({ status: r.status, body: (await r.json().catch(() => ({}))) as any });
export const get = (p: string, t: string) => fetch(`${API}${p}`, { headers: H(t) }).then(j);
export const post = (p: string, t: string, b: unknown) =>
  fetch(`${API}${p}`, { method: 'POST', headers: H(t), body: JSON.stringify(b) }).then(j);
export const patch = (p: string, t: string, b: unknown) =>
  fetch(`${API}${p}`, { method: 'PATCH', headers: H(t), body: JSON.stringify(b) }).then(j);
export const del = (p: string, t: string) => fetch(`${API}${p}`, { method: 'DELETE', headers: H(t) }).then(j);

export const LEAK = [
  /at\s+.+\(.*:\d+:\d+\)/i, /node_modules/i, /\.ts:\d+/i, /\.js:\d+/i,
  /select\s+.+from/i, /insert\s+into/i, /update\s+\w+\s+set/i, /delete\s+from/i,
  /QueryFailedError/i, /invalid input syntax/i, /relation ".*" does not exist/i,
  /column ".*" does not exist/i, /ECONNREFUSED/i, /password/i, /DROP TABLE/i,
];
export const noLeak = (b: unknown) => !LEAK.some((re) => re.test(JSON.stringify(b ?? {})));

export async function seedUser(db: any, id: string, email: string, role: string, tenantId: string | null): Promise<void> {
  const h = await argon2.hash('x', { type: argon2.argon2id });
  await db.query(
    `INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
     VALUES ($1,$2,'GDF',$3,$4,$5,'ATIVO',false,now(),now())`,
    [id, tenantId, email, h, role],
  );
}

export async function seedTenant(db: any, id: string, nome: string): Promise<void> {
  await db.query(
    `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,created_at,updated_at)
     VALUES ($1,$2,$3,'FRANQUIA',$4,'ATIVO',$5,'SP',now(),now())`,
    [id, nome, `${id.slice(0, 8)}-${Date.now().toString(36)}`, `${id.slice(0, 6)}@x.test`, nome],
  );
}

// JWT válido direto — o JwtStrategy revalida sub/role/status no banco (nada de mock).
export function mintToken(userId: string, role: string, tenantId: string | null): string {
  return jwt.sign({ sub: userId, role, tenantId, email: `${userId.slice(0, 8)}@x.test` }, JWT_SECRET, { expiresIn: '30m' });
}

export async function novoUsuarioToken(db: any, role: string, tenantId: string | null): Promise<{ id: string; token: string }> {
  const id = randomUUID();
  await seedUser(db, id, `gdf-${role.toLowerCase()}-${id.slice(0, 6)}@x.test`, role, tenantId);
  return { id, token: mintToken(id, role, tenantId) };
}

export function percentil(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, idx))];
}

const BUCKETS = [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];
export interface Hist { count: number; sum: number; le: Record<string, number>; }
export async function lerHistHttp(method: string, route: string): Promise<Hist> {
  const txt = await (await fetch(`${API}/metrics`, { headers: { authorization: `Bearer ${METRICS_TOKEN}` } })).text();
  const le: Record<string, number> = {}; let count = 0; let sum = 0;
  for (const line of txt.split('\n')) {
    if (!line.startsWith('techdriver_http_request_duration_seconds')) continue;
    if (!line.includes(`method="${method}"`) || !line.includes(`route="${route}"`)) continue;
    const v = Number(line.trim().split(/\s+/).pop());
    if (line.includes('_bucket{')) { const m = line.match(/le="([^"]+)"/); if (m) le[m[1]] = (le[m[1]] ?? 0) + v; }
    else if (line.includes('_count{')) count += v;
    else if (line.includes('_sum{')) sum += v;
  }
  return { count, sum, le };
}
export function pctDelta(a: Hist, d: Hist, p: number): number {
  const total = d.count - a.count;
  if (total <= 0) return 0;
  const alvo = (p / 100) * total;
  let prevCum = 0; let prevLe = 0;
  for (const b of [...BUCKETS, Infinity]) {
    const key = b === Infinity ? '+Inf' : String(b);
    const cum = (d.le[key] ?? 0) - (a.le[key] ?? 0);
    if (cum >= alvo) {
      if (b === Infinity) return prevLe * 1000;
      const frac = (alvo - prevCum) / Math.max(1, cum - prevCum);
      return (prevLe + frac * (b - prevLe)) * 1000;
    }
    prevCum = cum; prevLe = b === Infinity ? prevLe : b;
  }
  return prevLe * 1000;
}

export function printResults(R: Record<string, boolean>): number {
  const entries = Object.entries(R);
  const pass = entries.filter(([, v]) => v).length;
  for (const [k, v] of entries) console.log(`${v ? '✅' : '❌'} ${k}`);
  console.log(`\n${pass}/${entries.length} PASS`);
  if (pass !== entries.length) process.exitCode = 1;
  return pass;
}

export const uuid = randomUUID;
