/* eslint-disable no-console */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import * as argon2 from 'argon2';
import * as speakeasy from 'speakeasy';

export const API = process.env.API || 'http://localhost:3001/api/v1';
export const H = (t: string) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });
export const j = async (r: Response) => ({ status: r.status, body: (await r.json().catch(() => ({}))) as any });
export const get = (p: string, t: string) => fetch(`${API}${p}`, { headers: H(t) }).then(j);
export const post = (p: string, t: string, b: unknown) =>
  fetch(`${API}${p}`, { method: 'POST', headers: H(t), body: JSON.stringify(b) }).then(j);

// Login MFA-aware (mesmo fluxo dos harnesses gate-mapa-calor/*).
export async function login(email: string, password: string, mfaCache?: { get(): string | undefined; set(s: string): void }): Promise<string> {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }),
  });
  const body: any = await res.json().catch(() => ({}));
  const direct = body?.data?.access_token || body?.access_token;
  if (direct) return direct;
  const data = body?.data ?? body;
  const tempToken = data?.tempToken;
  if (!tempToken) throw new Error(`login falhou (${email}): ${res.status} ${JSON.stringify(body).slice(0, 200)}`);

  if (data?.mfaSetupRequired) {
    const s: any = await (await fetch(`${API}/auth/mfa/setup-token`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken }),
    })).json();
    const secret = s?.data?.secret || s?.secret;
    const code = speakeasy.totp({ secret, encoding: 'base32' });
    const f: any = await (await fetch(`${API}/auth/mfa/verify-setup-token`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken, code }),
    })).json();
    mfaCache?.set(secret);
    const tok = f?.data?.access_token || f?.access_token;
    if (!tok) throw new Error(`mfa/verify-setup-token falhou (${email}): ${JSON.stringify(f).slice(0, 200)}`);
    return tok;
  }
  if (data?.mfaRequired) {
    const secret = mfaCache?.get();
    if (!secret) throw new Error(`MFA já habilitado para ${email} e sem secret em cache`);
    const code = speakeasy.totp({ secret, encoding: 'base32' });
    const v: any = await (await fetch(`${API}/auth/mfa/validate`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken, code }),
    })).json();
    const tok = v?.data?.access_token || v?.access_token;
    if (!tok) throw new Error(`mfa/validate falhou (${email}): ${JSON.stringify(v).slice(0, 200)}`);
    return tok;
  }
  throw new Error(`login: fluxo MFA inesperado para ${email}`);
}

export async function seedUser(db: any, id: string, email: string, role: string, tenantId: string | null, pw: string): Promise<void> {
  const h = await argon2.hash(pw, { type: argon2.argon2id });
  await db.query(
    `INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
     VALUES ($1,$2,'GMCE',$3,$4,$5,'ATIVO',false,now(),now())`,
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

export function percentil(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, idx))];
}

export function printResults(R: Record<string, boolean>): void {
  const entries = Object.entries(R);
  const pass = entries.filter(([, v]) => v).length;
  for (const [k, v] of entries) console.log(`${v ? '✅' : '❌'} ${k}`);
  console.log(`\n${pass}/${entries.length} PASS`);
  if (pass !== entries.length) process.exitCode = 1;
}
