/* eslint-disable no-console */
/** Gate Cercas Geográficas — Critério 3 (RBAC). 10 papéis × 7 rotas. */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';
import { get, post, patch, del, seedTenant, novoUsuarioToken, printResults, uuid } from './_lib';
import { seedCidade, cercaBody, limparTenant } from './_geo';

const MATRIZ = ['MASTER_ADMIN', 'SUPER_ADMIN'];
const SEM_ESCRITA_COM_LEITURA = ['DRIVER', 'PASSENGER']; // GET liberado, resto 403
const SEM_ACESSO = ['FINANCIAL_ADMIN', 'AUDITOR_ADMIN', 'SUPPORT_ADMIN', 'CONTADOR'];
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
    await seedTenant(db, A, `GEO-RBAC-A-${A.slice(0, 8)}`);
    await seedTenant(db, B, `GEO-RBAC-B-${B.slice(0, 8)}`);
    const master = await novoUsuarioToken(db, 'MASTER_ADMIN', null);
    const cidA = await seedCidade(db, A);
    const cidB = await seedCidade(db, B);
    const seed = async (tid: string, cid: string, nome: string) =>
      (await post(`/geofences?tenantId=${tid}`, master.token, cercaBody({ cidadeId: cid, nome }))).body?.data?.id;
    const idA = await seed(A, cidA, 'rA');
    const idB = await seed(B, cidB, 'rB');

    const tokens: Record<string, { token: string; id: string }> = {};
    // DRIVER/PASSENGER e FRANQUIA são sempre vinculados a um tenant no mundo real.
    const comTenant = [...FRANQUIA, ...SEM_ESCRITA_COM_LEITURA];
    for (const role of [...MATRIZ, ...SEM_ESCRITA_COM_LEITURA, ...SEM_ACESSO, ...FRANQUIA]) {
      tokens[role] = await novoUsuarioToken(db, role, comTenant.includes(role) ? A : null);
    }
    // 1 cerca de rede (tenant_id NULL) para provar que DRIVER/PASSENGER a enxergam.
    await post(`/geofences`, master.token, cercaBody({ cidadeId: cidA, nome: 'cerca-de-rede' }));
    const rotasEscrita = (t: string, id: string, cid: string): [string, Promise<{ status: number }>][] => ([
      ['POST /', post(`/geofences?tenantId=${A}`, t, cercaBody({ cidadeId: cid }))],
      ['PATCH /:id', patch(`/geofences/${id}`, t, { nome: 'x' })],
      ['PATCH /:id/toggle-active', patch(`/geofences/${id}/toggle-active`, t, {})],
      ['POST /:id/duplicate', post(`/geofences/${id}/duplicate`, t, {})],
      ['DELETE /:id', del(`/geofences/${id}`, t)],
    ]);

    // ── Matriz: rede inteira ──
    for (const role of MATRIZ) {
      const t = tokens[role].token;
      const rede = await get('/geofences', t);
      const ids = (rede.body?.data ?? []).map((c: any) => c.id);
      R[`${role}: GET sem tenantId → 200 e vê rede (A e B)`] = rede.status === 200 && ids.includes(idA) && ids.includes(idB);
      const cria = await post(`/geofences?tenantId=${B}`, t, cercaBody({ cidadeId: cidB, nome: `por-${role}` }));
      R[`${role}: cria cerca em qualquer tenant → 201`] = [200, 201].includes(cria.status) && cria.body?.data?.tenantId === B;
      R[`${role}: edita cerca de qualquer tenant → 200`] = (await patch(`/geofences/${idA}`, t, { nome: `edit-${role}` })).status === 200;
    }

    // ── DRIVER / PASSENGER: GET liberado, escrita 403 ──
    for (const role of SEM_ESCRITA_COM_LEITURA) {
      const t = tokens[role].token;
      const l = await get('/geofences', t);
      R[`${role}: GET /geofences → 200 (documentação confirmada — motorista vê a região no mapa)`] = l.status === 200;
      R[`${role}: GET escopado ao próprio tenant + cercas de rede (nunca outra franquia)`] =
        (l.body?.data ?? []).every((c: any) => c.tenantId === A || c.tenantId == null);
      R[`${role}: enxerga a cerca de rede`] =
        (l.body?.data ?? []).some((c: any) => c.tenantId == null && c.nome === 'cerca-de-rede');
      const res = await Promise.all(rotasEscrita(t, idA, cidA).map(([, p]) => p));
      R[`${role}: 403 em TODAS as 5 rotas de escrita`] = res.every((r) => r.status === 403);
    }

    // ── Sem acesso: 403 em TODAS as 7 rotas ──
    for (const role of SEM_ACESSO) {
      const t = tokens[role].token;
      const todas = [
        get('/geofences', t), get(`/geofences/${idA}`, t),
        ...rotasEscrita(t, idA, cidA).map(([, p]) => p),
      ];
      const res = await Promise.all(todas);
      R[`${role}: 403 em TODAS as 7 rotas (sem acesso ao módulo)`] = res.every((r) => r.status === 403);
    }

    // ── Franquia: só o próprio tenant, ?tenantId externo ignorado ──
    for (const role of FRANQUIA) {
      const t = tokens[role].token;
      const rede = await get('/geofences', t);
      R[`${role} (tenant A): GET → só cercas de A/rede, nunca outra franquia`] =
        rede.status === 200 && (rede.body?.data ?? []).every((c: any) => c.tenantId === A || c.tenantId == null);
      const forcado = await get(`/geofences?tenantId=${B}`, t);
      R[`${role}: GET ?tenantId=B forçado → ignorado`] =
        forcado.status === 200 && (forcado.body?.data ?? []).every((c: any) => c.tenantId === A || c.tenantId == null);
      const criaB = await post(`/geofences?tenantId=${B}`, t, cercaBody({ cidadeId: cidA, nome: `franq-${role}` }));
      R[`${role}: POST ?tenantId=B → cria no PRÓPRIO tenant A (fail-closed)`] =
        [200, 201].includes(criaB.status) && criaB.body?.data?.tenantId === A;
      R[`${role}: GET cerca de B por id → 403`] = (await get(`/geofences/${idB}`, t)).status === 403;
    }
    // franquia sem tenant no token → fail-closed
    const semTenant = await novoUsuarioToken(db, 'TENANT_ADMIN', null);
    const rSem = await get('/geofences', semTenant.token);
    R['TENANT_ADMIN sem tenant no token: GET → 403 (fail-closed, nunca rede inteira)'] = rSem.status === 403;

    await limparTenant(db, [A, B]);
  } finally {
    printResults(R);
    await qr.release();
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
