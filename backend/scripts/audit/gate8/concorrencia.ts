/* eslint-disable no-console */
/**
 * GATE 8 — Corporativo · concorrência REAL (N=20) contra API + Postgres.
 *   criar empresa (mesmo CNPJ) · aprovar+converter solicitação · gerar fatura
 *
 *   NODE_ENV=test TS_NODE_TRANSPILE_ONLY=1 DB_HOST=localhost DB_PORT=5434 \
 *   DB_PASSWORD=... API=http://localhost:3001/api/v1 \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate8/concorrencia.ts
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import AppDataSource from '../../../src/database/typeorm.config';
import { randomUUID } from 'crypto';

const API = process.env.API || 'http://localhost:3001/api/v1';
const H = (t: string) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });
const j = async (r: Response) => ({ status: r.status, body: await r.json().catch(() => ({})) });
const post = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'POST', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);
const patch = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'PATCH', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);
const N = 20;

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};
  const T = randomUUID(), adm = randomUUID();
  const email = `g8c-${T.slice(0, 8)}@x.test`, PW = 'G8Conc!2026';

  const login = async () => {
    const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) });
    return (await r.json() as any)?.data?.access_token as string | undefined;
  };

  try {
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,'G8 Conc',$2,'c@x.test','ATIVO','G8C','SP',now(),now())`, [T, `g8c-${T.slice(0, 8)}`]);
    const h = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'Adm',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [adm, T, email, h]);
    const tk = await login();
    if (!tk) throw new Error('sem token');

    // ── 1 · criar empresa (mesmo CNPJ) N vezes concorrente ──────────────
    const empresas = await Promise.all(Array.from({ length: N }, () =>
      post(`/corporate/${T}/companies`, tk, { razaoSocial: 'C', nomeFantasia: 'C', cnpj: '11222333000181' })));
    const ok201 = empresas.filter((e) => e.status === 201).length;
    const [{ n1 }] = await db.query(`SELECT count(*)::int n1 FROM corporate_companies WHERE tenant_id=$1`, [T]);
    R[`§CONC: ${N} POST empresa (mesmo CNPJ) concorrentes → 1 empresa (201=${ok201}, linhas=${n1})`] = n1 === 1;
    const empId = empresas.find((e) => e.status === 201)?.body?.data?.id;

    // contrato + funcionário para as etapas seguintes
    await post(`/corporate/${T}/contracts`, tk, { empresaId: empId, numero: 'CT', dataInicial: '2026-01-01', dataFinal: '2026-12-31', status: 'ATIVO' });
    const fn = (await post(`/corporate/${T}/employees`, tk, { empresaId: empId, nome: 'F', status: 'ATIVO' })).body?.data?.id;

    // ── 2 · aprovar+converter a MESMA solicitação N vezes concorrente ───
    const sol = (await post(`/corporate/${T}/ride-requests`, tk, { empresaId: empId, funcionarioId: fn, tipo: 'INDIVIDUAL', origem: 'X', destino: 'Y', dataHora: '2026-07-08T10:00:00' })).body?.data?.id;
    await patch(`/corporate/ride-requests/${sol}/status`, tk, { status: 'APROVADA' });
    const convs = await Promise.all(Array.from({ length: N }, () => patch(`/corporate/ride-requests/${sol}/status`, tk, { status: 'CONVERTIDA' })));
    const conv200 = convs.filter((c) => c.status === 200).length;
    const [{ n2 }] = await db.query(`SELECT count(*)::int n2 FROM corporate_rides WHERE request_id=$1`, [sol]);
    const [{ st }] = await db.query(`SELECT status st FROM corporate_ride_requests WHERE id=$1`, [sol]);
    R[`§CONC: ${N} conversões concorrentes da mesma solicitação → 1 corrida (200=${conv200}, corridas=${n2}, status=${st})`] = n2 === 1 && st === 'CONVERTIDA';

    // ── 3 · gerar fatura do mesmo (empresa, período) N vezes concorrente ─
    // política permissiva + 2 corridas CONCLUÍDAS reais em dias úteis de agosto
    await patch(`/corporate/usage-rules/${empId}`, tk, { tenantId: T, permissoes: { urbanas: true }, restricoes: { horarioInicio: '00:00', horarioFim: '23:59', diasSemana: [0, 1, 2, 3, 4, 5, 6], limiteFinanceiroMensal: 0 } });
    for (const d of ['2026-08-03', '2026-08-04']) {
      const rid = (await post(`/corporate/${T}/rides`, tk, { empresaId: empId, funcionarioId: fn, data: `${d}T10:00:00`, origem: 'A', destino: 'B', valor: 100 })).body?.data?.id;
      await patch(`/corporate/rides/${rid}/status`, tk, { status: 'EM_ANDAMENTO' });
      await patch(`/corporate/rides/${rid}/status`, tk, { status: 'CONCLUIDA' });
    }
    const faturas = await Promise.all(Array.from({ length: N }, () =>
      post(`/corporate/${T}/invoices`, tk, { empresaId: empId, periodoInicio: '2026-08-01', periodoFim: '2026-08-31' })));
    const fat201 = faturas.filter((f) => f.status === 201).length;
    const [{ n3 }] = await db.query(`SELECT count(*)::int n3 FROM corporate_invoices WHERE tenant_id=$1 AND status <> 'CANCELADA'`, [T]);
    const [{ soma }] = await db.query(`SELECT COALESCE(SUM(valor),0) soma FROM corporate_invoices WHERE tenant_id=$1 AND status <> 'CANCELADA'`, [T]);
    R[`§CONC: ${N} gerações concorrentes de fatura (mesmo período) → 1 fatura, valor=200 (201=${fat201}, faturas=${n3}, soma=${soma})`] =
      n3 === 1 && Math.abs(Number(soma) - 200) < 0.01;
    // uma corrida não pode ter mais de 1 invoice_id (a coluna é escalar, mas
    // conferimos que a soma dos valores das faturas == soma das corridas faturadas)
    const [{ vf }] = await db.query(`SELECT COALESCE(SUM(valor),0) vf FROM corporate_invoices WHERE tenant_id=$1 AND status<>'CANCELADA'`, [T]);
    const [{ vr }] = await db.query(`SELECT COALESCE(SUM(valor),0) vr FROM corporate_rides WHERE tenant_id=$1 AND invoice_id IS NOT NULL`, [T]);
    R['§CONC: Σ valor das faturas == Σ valor das corridas faturadas (sem dupla contagem)'] = Math.abs(Number(vf) - Number(vr)) < 0.01;

    console.log(`\n${'═'.repeat(84)}\n  GATE 8 · CORPORATIVO — CONCORRÊNCIA REAL (N=${N})\n${'═'.repeat(84)}`);
    let all = true;
    for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
    console.log('═'.repeat(84));
    console.log(`  ${all ? '🟢 SEM DUPLICIDADE · SEM RACE · SEM ESTADO IMPOSSÍVEL' : '❌ FALHA'}`);
    process.exitCode = all ? 0 : 1;
  } finally {
    for (const tbl of ['corporate_invoices', 'corporate_rides', 'corporate_ride_requests', 'corporate_usage_rules', 'corporate_employees', 'corporate_contracts', 'corporate_companies', 'controladoria_lancamentos', 'audit_logs']) {
      await db.query(`DELETE FROM ${tbl} WHERE tenant_id=$1`, [T]).catch(() => {});
    }
    await db.query(`DELETE FROM users WHERE id=$1`, [adm]).catch(() => {});
    await db.query(`DELETE FROM tenants WHERE id=$1`, [T]).catch(() => {});
    console.log('[cleanup] cenário de concorrência Gate 8 removido.');
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
