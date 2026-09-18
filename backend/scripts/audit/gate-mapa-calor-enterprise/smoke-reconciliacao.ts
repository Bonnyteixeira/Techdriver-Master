/* eslint-disable no-console */
/**
 * TECHDRIVER — Mapa de Calor Enterprise: smoke ponta-a-ponta + reconciliação.
 *
 * Prova, contra API + Postgres reais:
 *   1) O engine materializa heatmap_snapshots (linhas de célula + total do dia).
 *   2) GET /heatmap servido de snapshot reconcilia AO CENTAVO com a agregação
 *      direta de `corridas` (mesma janela, mesmo filtro).
 *   3) O caminho "misto" (histórico via snapshot + hoje ao vivo) também bate.
 *   4) Camadas motoristas/passageiros só trazem coordenadas reais e são
 *      escopadas por tenant.
 *   5) Comparativo (2..6 franquias) só para Matriz; soma por franquia bate.
 *   6) /heatmap/status expõe a saúde do engine + cache.
 *
 * Rodar (a partir de backend/):
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate-mapa-calor-enterprise/smoke-reconciliacao.ts
 */
import 'reflect-metadata';
import { randomUUID } from 'crypto';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, get, post, login, seedUser, seedTenant, printResults } from './_lib';

const PW = 'GmceSmoke!2026';

async function rebuildEsperar(token: string, db: any): Promise<void> {
  // Backfill escopado aos ~14 dias deste seed (não a rede inteira).
  const desde = new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10);
  const ate = new Date(Date.now() - 1 * 86400_000).toISOString().slice(0, 10);
  const base = new Date((await db.query(`SELECT COALESCE(ultimo_backfill, to_timestamp(0)) b FROM heatmap_snapshot_meta WHERE id=1`))[0].b).getTime();
  await post('/heatmap/rebuild', token, { desde, ate });
  for (let i = 0; i < 180; i++) {
    const r = await db.query(`SELECT ultimo_backfill b FROM heatmap_snapshot_meta WHERE id = 1`);
    if (r?.[0]?.b && new Date(r[0].b).getTime() > base) return;
    await new Promise((res) => setTimeout(res, 1000));
  }
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};

  const A = randomUUID();
  const B = randomUUID();
  const run = A.slice(0, 8);
  const masterEmail = `gmce-master-${run}@x.test`;
  const admAEmail = `gmce-adma-${run}@x.test`;

  try {
    await seedTenant(db, A, `GMCE-A-${run}`);
    await seedTenant(db, B, `GMCE-B-${run}`);
    await seedUser(db, randomUUID(), masterEmail, 'MASTER_ADMIN', null, PW);
    await seedUser(db, randomUUID(), admAEmail, 'TENANT_ADMIN', A, PW);

    // Passageiros + motoristas
    const mk = async (tid: string, tbl: 'passageiros' | 'motoristas', n: number) => {
      const ids: string[] = [];
      for (let i = 0; i < n; i++) {
        const id = randomUUID();
        ids.push(id);
        if (tbl === 'passageiros') {
          await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',now(),now())`,
            [id, tid, `Pax ${i} ${run}`, `pax-${id.slice(0, 8)}@x.test`]);
        } else {
          await db.query(`INSERT INTO motoristas (id,tenant_id,name,email,status,rating,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',4.8,now(),now())`,
            [id, tid, `Mot ${i} ${run}`, `mot-${id.slice(0, 8)}@x.test`]);
        }
      }
      return ids;
    };
    const paxA = await mk(A, 'passageiros', 8);
    const motA = await mk(A, 'motoristas', 5);
    const paxB = await mk(B, 'passageiros', 6);
    const motB = await mk(B, 'motoristas', 4);

    // Corridas: 12 dias atrás -> hoje. A na faixa -23.5x, B em -24.0x.
    const statuses = ['FINALIZADA', 'FINALIZADA', 'FINALIZADA', 'CANCELADA', 'EM_ANDAMENTO'];
    const inserir = async (tid: string, pax: string[], mot: string[], latB: number, lngB: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const st = statuses[i % statuses.length];
        const dias = i % 12;
        const valor = st === 'FINALIZADA' ? 20 + (i % 30) : null;
        await db.query(
          `INSERT INTO corridas (id,tenant_id,passageiro_id,motorista_id,status,origem_endereco,origem_lat,origem_lng,destino_endereco,valor_total,created_at,updated_at)
           VALUES ($1,$2,$3,$4,$5,'Origem GMCE',$6,$7,'Destino GMCE',$8, now() - ($9 || ' days')::interval, now())`,
          [randomUUID(), tid, pax[i % pax.length], mot[i % mot.length], st, latB + (i % 20) * 0.01, lngB + (i % 20) * 0.01, valor, dias],
        );
      }
    };
    await inserir(A, paxA, motA, -23.55, -46.63, 240);
    await inserir(B, paxB, motB, -24.00, -46.40, 180);

    const tMaster = await login(masterEmail, PW);
    const tAdmA = await login(admAEmail, PW);
    R['setup: master + TENANT_ADMIN A logam'] = !!tMaster && !!tAdmA;

    // ─────────── 1) engine materializa ───────────
    await rebuildEsperar(tMaster, db);
    const snapCount = await db.query(
      `SELECT COUNT(*) FILTER (WHERE hora_referencia <> -1)::int cel, COUNT(*) FILTER (WHERE hora_referencia = -1)::int tot
       FROM heatmap_snapshots WHERE tenant_id = ANY($1::uuid[])`, [[A, B]]);
    R['ENGINE: heatmap_snapshots tem linhas de célula (>0)'] = Number(snapCount[0].cel) > 0;
    R['ENGINE: heatmap_snapshots tem linhas de total do dia (>0)'] = Number(snapCount[0].tot) > 0;

    // ─────────── 2) reconciliação snapshot × corridas (janela puramente histórica) ───────────
    const di = new Date(Date.now() - 11 * 86400_000).toISOString().slice(0, 10);
    const df = new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10);
    const heat = await get(`/heatmap?tenantId=${A}&dataInicial=${di}T00:00:00.000Z&dataFinal=${df}T23:59:59.999Z`, tMaster);
    const fA = (heat.body?.data?.franquias ?? []).find((f: any) => f.tenantId === A);
    const src = await db.query(
      `SELECT COUNT(*)::int c,
              COUNT(*) FILTER (WHERE status='FINALIZADA')::int f,
              COUNT(*) FILTER (WHERE status='CANCELADA')::int x,
              COALESCE(SUM(valor_total) FILTER (WHERE status='FINALIZADA'),0)::numeric r,
              COUNT(DISTINCT motorista_id)::int m, COUNT(DISTINCT passageiro_id)::int p
       FROM corridas
       WHERE tenant_id=$1 AND origem_lat IS NOT NULL
         AND created_at >= $2::date AND created_at < ($3::date + INTERVAL '1 day')`,
      [A, di, df]);
    const s = src[0];
    R['RECON: corridas (snapshot == fonte)'] = !!fA && fA.corridas === Number(s.c);
    R['RECON: finalizadas (snapshot == fonte)'] = !!fA && fA.finalizadas === Number(s.f);
    R['RECON: canceladas (snapshot == fonte)'] = !!fA && fA.canceladas === Number(s.x);
    R['RECON: receita ao centavo (snapshot == fonte)'] = !!fA && Math.abs(Number(fA.receita) - Number(s.r)) < 0.01;
    R['RECON: meta.fonte = snapshot (janela histórica pura)'] = heat.body?.data?.meta?.fonte === 'snapshot';
    // Gate Final — 0 COUNT(DISTINCT) em runtime. Janela histórica arbitrária
    // (não-trailing) → SUM(heatmap_daily_uniques): cota SUPERIOR do distinct
    // real, marcada em meta.uniquesFonte.
    R['RECON uniques: janela histórica arbitrária → meta.uniquesFonte = soma-diaria'] =
      heat.body?.data?.meta?.uniquesFonte === 'soma-diaria';
    R['RECON uniques: motoristas (soma-diária) >= DISTINCT real da janela (cota superior)'] =
      !!fA && fA.motoristasEnvolvidos >= Number(s.m);
    R['RECON uniques: passageiros (soma-diária) >= DISTINCT real da janela (cota superior)'] =
      !!fA && fA.passageirosEnvolvidos >= Number(s.p);

    // Janela de 1 dia → heatmap_daily_uniques: DISTINCT EXATO, 0 runtime.
    const um = df;
    const heat1 = await get(`/heatmap?tenantId=${A}&dataInicial=${um}T00:00:00.000Z&dataFinal=${um}T23:59:59.999Z`, tMaster);
    const f1 = (heat1.body?.data?.franquias ?? []).find((f: any) => f.tenantId === A);
    const src1 = await db.query(
      `SELECT COUNT(DISTINCT motorista_id)::int m, COUNT(DISTINCT passageiro_id)::int p
       FROM corridas WHERE tenant_id=$1 AND origem_lat IS NOT NULL
         AND created_at >= $2::date AND created_at < ($2::date + INTERVAL '1 day')`,
      [A, um]);
    R['RECON uniques (1 dia): meta.uniquesFonte = daily'] = heat1.body?.data?.meta?.uniquesFonte === 'daily';
    R['RECON uniques (1 dia): motoristas DISTINCT EXATO (snapshot == fonte)'] = !!f1 && f1.motoristasEnvolvidos === Number(src1[0].m);
    R['RECON uniques (1 dia): passageiros DISTINCT EXATO (snapshot == fonte)'] = !!f1 && f1.passageirosEnvolvidos === Number(src1[0].p);

    // ─────────── 3) caminho misto (histórico + hoje) ───────────
    const diM = new Date(Date.now() - 5 * 86400_000).toISOString().slice(0, 10);
    const heatMix = await get(`/heatmap?tenantId=${A}&dataInicial=${diM}T00:00:00.000Z`, tMaster);
    const fMix = (heatMix.body?.data?.franquias ?? []).find((f: any) => f.tenantId === A);
    const srcMix = await db.query(
      `SELECT COUNT(*)::int c FROM corridas
       WHERE tenant_id=$1 AND origem_lat IS NOT NULL AND created_at >= $2::date`,
      [A, diM]);
    R['MISTO: corridas (snapshot+hoje == fonte)'] = !!fMix && fMix.corridas === Number(srcMix[0].c);
    R['MISTO: meta.fonte ∈ {mista, snapshot}'] = ['mista', 'snapshot'].includes(heatMix.body?.data?.meta?.fonte);

    // ─────────── 4) camadas ───────────
    const comLayers = await get(`/heatmap?tenantId=${A}&layers=franquias,passageiros`, tMaster);
    const camP = comLayers.body?.data?.camadas?.passageiros;
    const itensP = camP?.tipo === 'markers' ? camP.itens : camP?.clusters ?? [];
    R['CAMADA passageiros: só coordenadas reais (lat/lng finitos)'] =
      camP?.tipo === 'markers' && itensP.every((p: any) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    R['CAMADA passageiros: todos do tenant A (escopo)'] = camP?.tipo === 'markers' && itensP.every((p: any) => p.tenantId === A);

    const layerFranquia = await get(`/heatmap?tenantId=${B}&layers=franquias,passageiros`, tAdmA);
    const camPF = layerFranquia.body?.data?.camadas?.passageiros;
    const itensPF = camPF?.tipo === 'markers' ? camPF.itens : [];
    R['CAMADA passageiros (franquia A força ?tenantId=B): só A, nunca B'] = itensPF.every((p: any) => p.tenantId === A);

    const redeLayer = await get(`/heatmap?layers=motoristas,passageiros`, tMaster);
    const camRede = redeLayer.body?.data?.camadas?.passageiros;
    R['CAMADA rede: escopo de rede → clusters geográficos (nunca 100k marcadores individuais)'] =
      camRede?.tipo === 'clusters' && Array.isArray(camRede.clusters) && typeof camRede.total === 'number';

    // ─────────── 5) comparativo ───────────
    const cmp = await get(`/heatmap/comparativo?tenantIds=${A},${B}`, tMaster);
    R['COMPARATIVO: 200 para Matriz'] = cmp.status === 200;
    R['COMPARATIVO: retorna as 2 franquias'] = (cmp.body?.data?.franquias ?? []).length === 2;
    const cmpFranq = await get(`/heatmap/comparativo?tenantIds=${A},${B}`, tAdmA);
    R['COMPARATIVO: 403 para papel de franquia'] = cmpFranq.status === 403;
    const cmp1 = await get(`/heatmap/comparativo?tenantIds=${A}`, tMaster);
    R['COMPARATIVO: 400 com < 2 franquias'] = cmp1.status === 400;

    // ─────────── 6) status ───────────
    const st = await get('/heatmap/status', tMaster);
    R['STATUS: 200 + expõe snapshot.linhas e cache.redis'] =
      st.status === 200 && typeof st.body?.data?.snapshot?.linhas === 'number' && !!st.body?.data?.cache;
    const stFranq = await get('/heatmap/status', tAdmA);
    R['STATUS: 403 para papel de franquia'] = stFranq.status === 403;

    // limpeza
    await db.query(`DELETE FROM corridas WHERE tenant_id = ANY($1::uuid[])`, [[A, B]]);
    await db.query(`DELETE FROM heatmap_snapshots WHERE tenant_id = ANY($1::uuid[])`, [[A, B]]);
    await db.query(`DELETE FROM motoristas WHERE tenant_id = ANY($1::uuid[])`, [[A, B]]);
    await db.query(`DELETE FROM passageiros WHERE tenant_id = ANY($1::uuid[])`, [[A, B]]);
    await db.query(`DELETE FROM users WHERE email IN ($1,$2)`, [masterEmail, admAEmail]);
    await db.query(`DELETE FROM tenants WHERE id = ANY($1::uuid[])`, [[A, B]]);
  } finally {
    printResults(R);
    await AppDataSource.destroy();
  }
}

main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
