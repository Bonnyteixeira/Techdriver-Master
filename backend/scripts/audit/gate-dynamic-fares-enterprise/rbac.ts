/* eslint-disable no-console */
/**
 * Gate Enterprise Tarifas Dinâmicas — Critério 3 (RBAC).
 * 10 papéis × 7 rotas. API + Postgres reais.
 */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';
import { get, post, patch, del, seedTenant, novoUsuarioToken, printResults, uuid } from './_lib';

const regra = (over: Record<string, unknown> = {}) => ({
  nome: 'r', dias: ['Segunda-feira'],
  horarios: [{ id: uuid(), horaInicio: '18:00', horaFim: '22:00', percentual: 10 }],
  aplicacao: 'TODAS', ...over,
});

// esperado por papel: [podeLerRede, podeEscreverProprio, escolheTenant]
const MATRIZ_FULL = ['MASTER_ADMIN', 'SUPER_ADMIN'];
const MATRIZ_FIN: string[] = [];
const SEM_ACESSO = ['FINANCIAL_ADMIN', 'AUDITOR_ADMIN', 'SUPPORT_ADMIN', 'DRIVER', 'PASSENGER', 'CONTADOR'];
const FRANQUIA = ['TENANT_ADMIN', 'MANAGER', 'FRANCHISEE'];

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;
  const R: Record<string, boolean> = {};
  const A = uuid(); const B = uuid();

  try {
    await seedTenant(db, A, `GDF-RBAC-A-${A.slice(0, 8)}`);
    await seedTenant(db, B, `GDF-RBAC-B-${B.slice(0, 8)}`);
    const master = await novoUsuarioToken(db, 'MASTER_ADMIN', null);
    const seedRegra = async (tid: string, nome: string) => (await post(`/dynamic-fares?tenantId=${tid}`, master.token, regra({ nome }))).body?.data?.id;
    const idA = await seedRegra(A, 'rA');
    const idB = await seedRegra(B, 'rB');

    const tokens: Record<string, { token: string; id: string }> = {};
    for (const role of [...MATRIZ_FULL, ...MATRIZ_FIN, ...SEM_ACESSO, ...FRANQUIA]) {
      const tid = FRANQUIA.includes(role) ? A : null;
      tokens[role] = await novoUsuarioToken(db, role, tid);
    }

    // ── Matriz plena: vê rede, escolhe tenant ──
    for (const role of MATRIZ_FULL) {
      const t = tokens[role].token;
      const rede = await get('/dynamic-fares', t);
      const ids = (rede.body?.data ?? []).map((r: any) => r.id);
      R[`${role}: GET sem tenantId → 200 e vê rede (A e B)`] = rede.status === 200 && ids.includes(idA) && ids.includes(idB);
      const filtra = await get(`/dynamic-fares?tenantId=${B}`, t);
      R[`${role}: GET ?tenantId=B → só B`] = filtra.status === 200 && (filtra.body?.data ?? []).every((r: any) => r.tenantId === B);
      const cria = await post(`/dynamic-fares?tenantId=${B}`, t, regra({ nome: `por-${role}` }));
      R[`${role}: cria regra em qualquer tenant → 201`] = [200, 201].includes(cria.status) && cria.body?.data?.tenantId === B;
      const pat = await patch(`/dynamic-fares/${idA}`, t, { nome: `edit-${role}` });
      R[`${role}: edita regra de qualquer tenant → 200`] = pat.status === 200;
    }

    void MATRIZ_FIN;
    // ── Sem acesso: 403 em TODAS as rotas ──
    for (const role of SEM_ACESSO) {
      const t = tokens[role].token;
      const rotas: [string, Promise<{ status: number }>][] = [
        ['GET /', get('/dynamic-fares', t)],
        ['GET /:id', get(`/dynamic-fares/${idA}`, t)],
        ['POST /', post(`/dynamic-fares?tenantId=${A}`, t, regra())],
        ['PATCH /:id', patch(`/dynamic-fares/${idA}`, t, { nome: 'x' })],
        ['PATCH /:id/toggle-active', patch(`/dynamic-fares/${idA}/toggle-active`, t, {})],
        ['POST /:id/duplicate', post(`/dynamic-fares/${idA}/duplicate`, t, {})],
        ['DELETE /:id', del(`/dynamic-fares/${idA}`, t)],
      ];
      const res = await Promise.all(rotas.map(([, p]) => p));
      R[`${role}: 403 em TODAS as 7 rotas (sem acesso ao módulo)`] = res.every((r) => r.status === 403);
    }

    // ── Franquia: só o próprio tenant, ?tenantId externo ignorado ──
    for (const role of FRANQUIA) {
      const t = tokens[role].token;
      const rede = await get('/dynamic-fares', t);
      R[`${role} (tenant A): GET → só regras de A, nunca rede`] =
        rede.status === 200 && (rede.body?.data ?? []).length >= 1 && (rede.body?.data ?? []).every((r: any) => r.tenantId === A);
      const forcado = await get(`/dynamic-fares?tenantId=${B}`, t);
      R[`${role}: GET ?tenantId=B forçado → ignorado, só A`] =
        forcado.status === 200 && (forcado.body?.data ?? []).every((r: any) => r.tenantId === A);
      const criaB = await post(`/dynamic-fares?tenantId=${B}`, t, regra({ nome: `franq-${role}` }));
      const criouEmA = criaB.body?.data?.tenantId === A;
      R[`${role}: POST ?tenantId=B → cria no PRÓPRIO tenant A (fail-closed), nunca em B`] =
        [200, 201].includes(criaB.status) && criouEmA;
      const veB = await get(`/dynamic-fares/${idB}`, t);
      R[`${role}: GET regra de B por id → 403`] = veB.status === 403;
    }
    // franquia sem tenant no token → fail-closed
    const semTenant = await novoUsuarioToken(db, 'TENANT_ADMIN', null);
    const rSemTenant = await get('/dynamic-fares', semTenant.token);
    R['TENANT_ADMIN sem tenant no token: GET → negado/vazio (fail-closed, nunca rede)'] =
      rSemTenant.status === 403 || (rSemTenant.status === 200 && (rSemTenant.body?.data ?? []).length === 0);

    await db.query(`DELETE FROM dynamic_fare_rules WHERE tenant_id = ANY($1::uuid[])`, [[A, B]]);
    await db.query(`DELETE FROM users WHERE email LIKE 'gdf-%'`);
    await db.query(`DELETE FROM tenants WHERE id = ANY($1::uuid[])`, [[A, B]]);
  } finally {
    printResults(R);
    await qr.release();
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
