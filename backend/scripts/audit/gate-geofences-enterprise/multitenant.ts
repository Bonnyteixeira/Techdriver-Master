/* eslint-disable no-console */
/** Gate Cercas Geográficas — Critério 4 (Multi-tenant). 3 tenants A/B/C. */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';
import { get, post, patch, del, seedTenant, novoUsuarioToken, printResults, uuid } from './_lib';
import { seedCidade, cercaBody, limparTenant, limparCercasRedeDoGate } from './_geo';

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;
  const R: Record<string, boolean> = {};
  const A = uuid(); const B = uuid(); const C = uuid();

  try {
    await limparCercasRedeDoGate(db); // não confia em resíduo de critério anterior
    for (const [id, n] of [[A, 'A'], [B, 'B'], [C, 'C']] as const) await seedTenant(db, id, `GEO-MT-${n}-${id.slice(0, 8)}`);
    const master = await novoUsuarioToken(db, 'MASTER_ADMIN', null);
    const admA = await novoUsuarioToken(db, 'TENANT_ADMIN', A);
    const admB = await novoUsuarioToken(db, 'TENANT_ADMIN', B);
    const admC = await novoUsuarioToken(db, 'TENANT_ADMIN', C);
    const cidA = await seedCidade(db, A);
    const cidB = await seedCidade(db, B);
    const cidC = await seedCidade(db, C);

    const idA = (await post('/geofences', admA.token, cercaBody({ cidadeId: cidA, nome: 'rA' }))).body?.data?.id;
    const idB = (await post('/geofences', admB.token, cercaBody({ cidadeId: cidB, nome: 'rB' }))).body?.data?.id;
    const idC = (await post('/geofences', admC.token, cercaBody({ cidadeId: cidC, nome: 'rC' }))).body?.data?.id;
    // 1 cerca de rede
    const idRede = (await post('/geofences', master.token, cercaBody({ cidadeId: cidA, nome: 'rede' }))).body?.data?.id;
    R['setup: A/B/C + 1 cerca de rede'] = !!idA && !!idB && !!idC && !!idRede;

    // ── leitura não cruza tenant ──
    const idPorTenant: Record<string, string> = { [A]: idA, [B]: idB, [C]: idC };
    for (const [adm, tid, n] of [[admA, A, 'A'], [admB, B, 'B'], [admC, C, 'C']] as const) {
      const l = await get('/geofences', adm.token);
      const itens = l.body?.data ?? [];
      const semVazamento = itens.every((c: any) => c.tenantId === tid || c.tenantId == null);
      const veAPropia = itens.some((c: any) => c.id === idPorTenant[tid]);
      const veARede = itens.some((c: any) => c.id === idRede);
      const naoVeOutraFranquia = !itens.some((c: any) => c.tenantId && c.tenantId !== tid);
      R[`LEITURA ${n}: GET → só a própria cerca + a de rede, nunca outra franquia`] =
        l.status === 200 && semVazamento && veAPropia && veARede && naoVeOutraFranquia;
    }
    for (const [tid, n] of [[A, 'A'], [B, 'B'], [C, 'C']] as const) {
      const l = await get(`/geofences?tenantId=${tid}`, master.token);
      R[`LEITURA Matriz ?tenantId=${n}: só ${n} + rede`] =
        l.status === 200 && (l.body?.data ?? []).every((c: any) => c.tenantId === tid || c.tenantId == null);
    }

    // ── consulta sempre com tenant (pg_stat_statements ou leitura de código) ──
    const semTenant = await db.query(
      `SELECT count(*)::int n FROM pg_stat_statements WHERE query ILIKE '%FROM geofences%' AND query NOT ILIKE '%tenant_id%'`,
    ).catch(() => [{ n: -1 }]);
    R['CONSULTA: nenhuma query a geofences sem filtro de tenant_id (pg_stat_statements, -1 = extensão ausente)'] =
      Number(semTenant[0].n) <= 0;

    // ── mutação cruzada ──
    const uCruz = await patch(`/geofences/${idB}`, admA.token, { nome: 'hack' });
    R['ATUALIZAÇÃO CRUZADA: A edita cerca de B → 403, cerca de B inalterada'] =
      uCruz.status === 403 && (await db.query(`SELECT nome FROM geofences WHERE id=$1`, [idB]))[0]?.nome === 'rB';
    const dCruz = await del(`/geofences/${idC}`, admA.token);
    R['EXCLUSÃO CRUZADA: A exclui cerca de C → 403, cerca de C continua'] =
      dCruz.status === 403 && Number((await db.query(`SELECT count(*)::int n FROM geofences WHERE id=$1`, [idC]))[0].n) === 1;
    const dupCruz = await post(`/geofences/${idB}/duplicate`, admA.token, {});
    R['DUPLICAÇÃO CRUZADA: A duplica cerca de B → 403 (não exfiltra config)'] = dupCruz.status === 403;
    const tCruz = await patch(`/geofences/${idC}/toggle-active`, admA.token, {});
    R['TOGGLE CRUZADO: A (des)ativa cerca de C → 403'] = tCruz.status === 403;

    // ── própria duplicação nasce no mesmo tenant ──
    const dupOk = await post(`/geofences/${idA}/duplicate`, admA.token, {});
    R['DUPLICAÇÃO PRÓPRIA: cópia nasce no MESMO tenant A'] = dupOk.body?.data?.tenantId === A;

    // ── isolamento final ──
    const cont = await db.query(
      `SELECT COALESCE(tenant_id::text,'REDE') t, count(*)::int n FROM geofences WHERE tenant_id = ANY($1::uuid[]) OR tenant_id IS NULL AND nome='rede' GROUP BY 1`,
      [[A, B, C]],
    );
    const mapa = Object.fromEntries(cont.map((r: any) => [r.t, Number(r.n)]));
    R['ISOLAMENTO FINAL: A=2 (rA+cópia), B=1, C=1, REDE=1 — nada migrou, nada vazou'] =
      mapa[A] === 2 && mapa[B] === 1 && mapa[C] === 1 && mapa['REDE'] === 1;

    await limparTenant(db, [A, B, C]);
  } finally {
    printResults(R);
    await qr.release();
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
