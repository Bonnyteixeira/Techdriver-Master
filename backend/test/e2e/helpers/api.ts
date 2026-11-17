import { JwtService } from '@nestjs/jwt';
import { Client } from 'pg';

// Helpers da suíte e2e. Tudo vem de variável de ambiente — nenhum segredo
// fica no repositório. O script test/e2e/run-e2e.sh exporta as variáveis a
// partir dos containers sem imprimi-las.
//
//   E2E_API_URL     base da API (padrão http://127.0.0.1:3001/api/v1)
//   JWT_SECRET      o MESMO segredo do container techdriver_backend
//   E2E_DB_HOST/PORT/USER/PASSWORD/NAME  Postgres direto (não o PgBouncer)

export const API_URL = (process.env.E2E_API_URL || 'http://127.0.0.1:3001/api/v1').replace(/\/+$/, '');

export interface UsuarioFixture {
  id: string;
  email: string;
  role: string;
  tenantId: string | null;
  tokenVersion: number;
}

// Mesmas claims que o login emite (auth.service) — a JwtStrategy revalida
// usuário, status e tokenVersion no banco, então só serve para usuário real.
export function mintarJwt(u: UsuarioFixture, expiresIn = '30m'): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET ausente — rode via test/e2e/run-e2e.sh');
  return new JwtService({ secret }).sign(
    { sub: u.id, email: u.email, role: u.role, tenantId: u.tenantId, tokenVersion: u.tokenVersion },
    { expiresIn: expiresIn as any },
  );
}

export async function api<T = any>(
  method: string,
  path: string,
  opts: { token?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<{ status: number; body: T }> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.headers ?? {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let body: any = text;
  try { body = text ? JSON.parse(text) : null; } catch { /* corpo não-JSON */ }
  return { status: res.status, body };
}

// Conexão direta no Postgres (papel migrator, ignora RLS) — só para montar e
// inspecionar fixtures; as asserções de comportamento passam pela API.
export async function comBanco<T>(fn: (db: Client) => Promise<T>): Promise<T> {
  const db = new Client({
    host: process.env.E2E_DB_HOST || '127.0.0.1',
    port: parseInt(process.env.E2E_DB_PORT || '5434', 10),
    user: process.env.E2E_DB_USER,
    password: process.env.E2E_DB_PASSWORD,
    database: process.env.E2E_DB_NAME,
  });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

/**
 * MASTER_ADMIN efêmero, só para JWT mintado. A JwtStrategy recusa papel da
 * Matriz sem MFA ativo (MFA_REQUIRED_ROLES), e um banco recém-semeado só tem
 * admins sem MFA. Por isso a suíte cria o próprio admin com `mfa_enabled = true`
 * em vez de depender de dado ambiente ou ligar MFA numa conta real. O hash de
 * senha não é bcrypt (login por senha impossível), e a conta deve ser apagada no
 * afterAll com `removerUsuario`.
 */
export async function criarMasterE2E(): Promise<UsuarioFixture> {
  return comBanco(async (db) => (await db.query(
    `INSERT INTO users (name, email, password_hash, role, status, mfa_enabled)
     VALUES ('E2E Master', $1, 'e2e-sem-login', 'MASTER_ADMIN', 'ATIVO', true)
     RETURNING id, email, role, tenant_id AS "tenantId", token_version AS "tokenVersion"`,
    [`e2e.master.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 8)}@techdriver.test`],
  )).rows[0]);
}

export async function removerUsuario(id: string | undefined): Promise<void> {
  if (!id) return;
  await comBanco(async (db) => {
    await db.query(`DELETE FROM audit_logs WHERE user_id = $1`, [id]).catch(() => undefined);
    await db.query(`DELETE FROM users WHERE id = $1`, [id]);
  });
}

export async function buscarUsuarioAtivo(role: string): Promise<UsuarioFixture | null> {
  return comBanco(async (db) => {
    const r = await db.query(
      `SELECT id, email, role, tenant_id AS "tenantId", token_version AS "tokenVersion"
         FROM users WHERE role = $1 AND status = 'ATIVO' ORDER BY created_at LIMIT 1`,
      [role],
    );
    return r.rows[0] ?? null;
  });
}
