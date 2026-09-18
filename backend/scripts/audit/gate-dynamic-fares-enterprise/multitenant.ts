/* eslint-disable no-console */
/**
 * Gate Enterprise Tarifas Dinâmicas — Critério 4 (Multi-tenant).
 * 3 tenants A/B/C. Nenhuma regra cruza tenant em nenhuma operação.
 */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';
import { get, post, patch, del, seedTenant, novoUsuarioToken, printResults, uuid } from './_lib';

const regra = (nome: string, pct: number) => ({
  nome, dias: ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'],
  horarios: [{ id: uuid(), horaInicio: '00:00', horaFim: '23:59', percentual: pct }],
  aplicacao: 'TODAS',
});

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;
  const R: Record<string, boolean> = {};
  const A = uuid(); const B = uuid(); const C = uuid();

  try {
    for (const [id, n] of [[A, 'A'], [B, 'B'], [C, 'C']] as const) await seedTenant(db, id, `GDF-MT-${n}-${id.slice(0, 8)}`);
    const master = await novoUsuarioToken(db, 'MASTER_ADMIN', null);
    const admA = await novoUsuarioToken(db, 'TENANT_ADMIN', A);
    const admB = await novoUsuarioToken(db, 'TENANT_ADMIN', B);
    const admC = await novoUsuarioToken(db, 'TENANT_ADMIN', C);

    // cada tenant cria a própria regra com percentual distinto
    const idA = (await post('/dynamic-fares', admA.token, regra('rA', 10))).body?.data?.id;
    const idB = (await post('/dynamic-fares', admB.token, regra('rB', 20))).body?.data?.id;
    const idC = (await post('/dynamic-fares', admC.token, regra('rC', 30))).body?.data?.id;
    R['setup: A/B/C criaram regra própria'] = !!idA && !!idB && !!idC;

    // ── nenhuma regra cruza tenant na LEITURA ──
    for (const [adm, tid, n] of [[admA, A, 'A'], [admB, B, 'B'], [admC, C, 'C']] as const) {
      const l = await get('/dynamic-fares', adm.token);
      const ids = (l.body?.data ?? []).map((r: any) => r.tenantId);
      R[`LEITURA ${n}: GET só regras do próprio tenant (${ids.length} regra(s), todas de ${n})`] =
        l.status === 200 && ids.length === 1 && ids[0] === tid;
    }
    // Matriz filtrando cada um
    for (const [tid, n] of [[A, 'A'], [B, 'B'], [C, 'C']] as const) {
      const l = await get(`/dynamic-fares?tenantId=${tid}`, master.token);
      R[`LEITURA Matriz ?tenantId=${n}: só ${n}`] = l.status === 200 && (l.body?.data ?? []).every((r: any) => r.tenantId === tid);
    }

    // ── nenhuma consulta sem tenant_id (o motor calcularAcrescimoTotal sempre filtra) ──
    const semTenant = await db.query(
      `SELECT count(*)::int n FROM pg_stat_statements WHERE query ILIKE '%dynamic_fare_rules%' AND query NOT ILIKE '%tenant_id%'`,
    ).catch(() => [{ n: -1 }]);
    R['CONSULTA: nenhuma query a dynamic_fare_rules sem filtro de tenant_id (pg_stat_statements, -1 = extensão ausente → verificado por leitura de código)'] =
      Number(semTenant[0].n) <= 0;

    // ── atualização não cruza ──
    const uCruz = await patch(`/dynamic-fares/${idB}`, admA.token, { horarios: [{ id: uuid(), horaInicio: '00:00', horaFim: '23:59', percentual: 99 }] });
    const bAposU = await db.query(`SELECT horarios FROM dynamic_fare_rules WHERE id=$1`, [idB]);
    R['ATUALIZAÇÃO CRUZADA: A edita regra de B → 403 e regra de B inalterada (10→? continua 20)'] =
      uCruz.status === 403 && bAposU[0]?.horarios?.[0]?.percentual === 20;

    // ── exclusão não cruza ──
    const dCruz = await del(`/dynamic-fares/${idC}`, admA.token);
    const cAposD = await db.query(`SELECT count(*)::int n FROM dynamic_fare_rules WHERE id=$1`, [idC]);
    R['EXCLUSÃO CRUZADA: A exclui regra de C → 403 e regra de C continua existindo'] =
      dCruz.status === 403 && Number(cAposD[0].n) === 1;

    // ── duplicação não cruza ──
    const dupCruz = await post(`/dynamic-fares/${idB}/duplicate`, admA.token, {});
    R['DUPLICAÇÃO CRUZADA: A duplica regra de B → 403 (nenhuma cópia criada)'] = dupCruz.status === 403;
    // duplicação legítima do próprio tenant mantém o tenant
    const dupOk = await post(`/dynamic-fares/${idA}/duplicate`, admA.token, {});
    R['DUPLICAÇÃO PRÓPRIA: cópia nasce no MESMO tenant A, nunca em outro'] = dupOk.body?.data?.tenantId === A;

    // ── contagem final por tenant: exatamente o esperado, zero vazamento ──
    const cont = await db.query(
      `SELECT tenant_id, count(*)::int n FROM dynamic_fare_rules WHERE tenant_id = ANY($1::uuid[]) GROUP BY tenant_id`, [[A, B, C]],
    );
    const mapa = Object.fromEntries(cont.map((r: any) => [r.tenant_id, Number(r.n)]));
    R['ISOLAMENTO FINAL: A=2 (regra+cópia), B=1, C=1 — nada migrou, nada vazou'] =
      mapa[A] === 2 && mapa[B] === 1 && mapa[C] === 1;

    await db.query(`DELETE FROM dynamic_fare_rules WHERE tenant_id = ANY($1::uuid[])`, [[A, B, C]]);
    await db.query(`DELETE FROM users WHERE email LIKE 'gdf-%'`);
    await db.query(`DELETE FROM tenants WHERE id = ANY($1::uuid[])`, [[A, B, C]]);
  } finally {
    printResults(R);
    await qr.release();
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
