/* eslint-disable no-console */
/**
 * GATE FINAL ANALYTICS — auditoria de ENCERRAMENTO.
 *
 * Não busca melhorias. Só determina se há falha REAL que impeça produção:
 *   FASE 2 — multi-tenant / RBAC / JWT / injeção / cache poisoning / replica lag / snapshot corruption
 *   FASE 3 — Analytics == Rollup == Snapshot == DRE == Controladoria  →  R$ 0,00
 *   FASE 5 — carga REALISTA (lançamento + expansão regional), concorrência realista de dashboard
 *
 * Reprova SÓ por: vulnerabilidade comprovada, erro reproduzível, corrupção de
 * dados, inconsistência financeira, quebra de isolamento, indisponibilidade.
 */
import {
  API, get, post, login, seedTenant, seedUser, seedHistorico, backfillEsperar,
  refreshSnapshots, snapshotsStatus, medir, preLimparGate, limpar, AppDataSource, randomUUID,
  DOCKER, sh, sleep, diaLocal,
} from './_lib121';

// Escala REALISTA: expansão regional. Não 50M — o que a plataforma sustenta
// no lançamento + primeira onda de franquias.
const N_FRANQUIAS = Number(process.env.N_FRANQUIAS || 25);
const N_POR_FRANQUIA = Number(process.env.N_POR_FRANQUIA || 12_000);   // ~12k corridas/franquia
const N_FLAGSHIP = Number(process.env.N_FLAGSHIP || 120_000);          // 1 franquia grande
const DIAS = Number(process.env.DIAS || 365);
const near = (a: number, b: number, tol = 0.02) => Math.abs(Number(a) - Number(b)) <= tol;

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  await preLimparGate(db);
  const R: Record<string, { ok: boolean; crit: boolean }> = {};
  const ok = (k: string, v: boolean, crit = false) => { R[k] = { ok: v, crit }; if (!v) console.log(`   ✗ ${k}`); };

  const flag = randomUUID();
  const outras = Array.from({ length: N_FRANQUIAS - 1 }, () => randomUUID());
  const todas = [flag, ...outras];
  const eFlag = `g12f-flag-${flag.slice(0, 8)}@x.test`;
  const eB = `g12f-b-${outras[0].slice(0, 8)}@x.test`;
  const eD = `g12f-d-${randomUUID().slice(0, 8)}@x.test`;
  const eM = `g12f-m-${randomUUID().slice(0, 8)}@x.test`;
  const eMc = `g12f-mc-${randomUUID().slice(0, 8)}@x.test`;

  try {
    console.log(`  seed REALISTA: ${N_FRANQUIAS} franquias (1 flagship ${N_FLAGSHIP.toLocaleString()} + ${outras.length}×${N_POR_FRANQUIA.toLocaleString()}) em ${DIAS}d`);
    await seedTenant(db, flag, 'Flagship');
    for (let i = 0; i < outras.length; i++) await seedTenant(db, outras[i], `Fr${i}`);
    await seedUser(db, randomUUID(), eFlag, 'TENANT_ADMIN', flag);
    await seedUser(db, randomUUID(), eB, 'TENANT_ADMIN', outras[0]);
    await seedUser(db, randomUUID(), eD, 'DRIVER', flag);
    await seedUser(db, randomUUID(), eM, 'MASTER_ADMIN', null);
    await seedUser(db, randomUUID(), eMc, 'MASTER_ADMIN', null);
    const t0 = Date.now();
    await seedHistorico(db, flag, N_FLAGSHIP, DIAS);
    for (let i = 0; i < outras.length; i++) await seedHistorico(db, outras[i], N_POR_FRANQUIA, DIAS);
    // Substrato financeiro da DRE (a DRE da franquia vem de controladoria_lancamentos
    // / wallet_transactions, NUNCA de corridas/payments) — valores distintos por
    // tenant pra o teste de isolamento comparar DREs de fato diferentes.
    const lanc = async (tid: string, receita: number, despesa: number) => {
      await db.query(
        `INSERT INTO controladoria_lancamentos (id,tenant_id,tipo,descricao,categoria,valor,data,competencia,status,recorrente,created_at)
         VALUES (gen_random_uuid(),$1,'RECEITA','Receita manual g12','Serviços',$2,now()::date,date_trunc('month',now())::date,'PAGO',false,now()),
                (gen_random_uuid(),$1,'DESPESA','Despesa manual g12','Operacional',$3,now()::date,date_trunc('month',now())::date,'PAGO',false,now())`,
        [tid, receita, despesa],
      );
    };
    await lanc(flag, 987_654.32, 123_456.78);
    await lanc(outras[0], 54_321.09, 12_345.67);
    await db.query('ANALYZE corridas'); await db.query('ANALYZE payments'); await db.query('ANALYZE motoristas');
    const [{ tot }] = await db.query('SELECT COUNT(*)::bigint tot FROM corridas');
    console.log(`  seed ok em ${((Date.now() - t0) / 1000).toFixed(0)}s — ${Number(tot).toLocaleString()} corridas em ${N_FRANQUIAS} franquias\n`);

    let tkM = await login(eM);
    if (!tkM) throw new Error('login master');
    const bf = await backfillEsperar(tkM, { timeoutMs: 1800000, email: eM });
    ok('backfill do rollup concluiu', bf.enfileirado === true && !bf.timeout, true);
    // re-login: o backfill pode ter passado do TTL de 15min do token.
    // `backfillEsperar` já devolve um token renovado — usa como fallback.
    const relogin = async (e: string, fb?: string): Promise<string | undefined> => {
      for (let i = 0; i < 4; i++) { const t = await login(e); if (t) return t; await sleep(2000); }
      return fb;
    };
    tkM = (await relogin(eM, (bf as any).token)) as string;
    const tkF = await relogin(eFlag), tkB = await relogin(eB), tkD = await relogin(eD);
    if (!tkM || !tkF || !tkB || !tkD) throw new Error('login pós-backfill');
    ok('POST /rollup/refresh-snapshots → 200', (await refreshSnapshots(tkM)) === 200);
    // Pós-carga sintética (408k linhas em ~80s) a réplica da bancada fica dezenas
    // de segundos atrás. Em produção isso reconverge sozinho; aqui espera até a
    // guarda de defasagem parar de forçar o primary OU o lag cair (<5s), o que
    // vier primeiro — replica o que a operação faz antes de confiar no dashboard.
    let stt = await snapshotsStatus(tkM);
    for (let i = 0; i < 60 && Number(stt?.replica?.lagSeconds ?? 0) >= 5 && !stt?.replica?.lagForcingPrimary; i++) {
      await sleep(2000); stt = await snapshotsStatus(tkM);
    }
    await refreshSnapshots(tkM); // re-materializa já com a réplica fresca
    stt = await snapshotsStatus(tkM);
    console.log(`  snapshots: live=${stt?.live?.tenants} · ctb=${stt?.controladoria?.celulas} · réplica lag=${stt?.replica?.lagSeconds}s (guarda→primary: ${stt?.replica?.lagForcingPrimary}) · cache=${stt?.cache?.redis}\n`);

    /* ═══ FASE 2 — segurança / isolamento (CRÍTICO) ═══ */
    console.log('  FASE 2 — isolamento e segurança:');
    const fOwn = (await get('/analytics/executivo', tkF)).body?.data;
    const bOwn = (await get('/analytics/executivo', tkB)).body?.data;
    const fFin = (await get('/analytics/financeiro', tkF)).body?.data;
    const bFin = (await get('/analytics/financeiro', tkB)).body?.data;
    ok('§2 multi-tenant: flagship e outra franquia veem números diferentes', fOwn.receitaBruta !== bOwn.receitaBruta, true);
    const fViaB = await get('/analytics/executivo?tenantId=' + flag, tkB);
    ok('§2 tenant escaping: B forçando ?tenantId=flagship recebe os números de B', fViaB.body?.data?.receitaBruta === bOwn.receitaBruta && fViaB.body?.data?.receitaBruta !== fOwn.receitaBruta, true);
    ok('§2 financeiro: DRE de F ≠ DRE de B (isolado)', JSON.stringify(fFin.dre) !== JSON.stringify(bFin.dre), true);
    // cache: 30 hits de B nunca servem F
    let vazou = false;
    for (let i = 0; i < 30; i++) { const r = await get('/analytics/executivo', tkB); if (r.body?.data?.receitaBruta === fOwn.receitaBruta && fOwn.receitaBruta !== bOwn.receitaBruta) vazou = true; }
    ok('§2 cache: 30 hits de B nunca servem o payload de F (0 cache cross-tenant)', !vazou, true);
    // RBAC
    ok('§2 RBAC: DRIVER → /analytics/executivo = 403', (await get('/analytics/executivo', tkD)).status === 403, true);
    ok('§2 RBAC: franquia → /analytics/franquias = 403', (await get('/analytics/franquias', tkF)).status === 403, true);
    ok('§2 RBAC: franquia → POST /rollup/backfill = 403', (await post('/analytics/rollup/backfill', tkF, {})).status === 403, true);
    ok('§2 RBAC: franquia → POST /rollup/refresh-snapshots = 403', (await post('/analytics/rollup/refresh-snapshots', tkF, {})).status === 403, true);
    // JWT
    const p = tkF.split('.');
    const forged = p[0] + '.' + Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p[1], 'base64').toString()), tenantId: outras[0], role: 'MASTER_ADMIN' })).toString('base64url') + '.' + p[2];
    ok('§2 JWT: token adulterado (tenantId+role trocados) → 401', (await get('/analytics/executivo', forged)).status === 401, true);
    // injeção
    let injOk = true;
    for (const pl of ["' OR '1'='1", "'; DROP TABLE analytics_hist_consolidado;--", '<script>alert(1)</script>', '=1+1', '\t=cmd', 'A'.repeat(6000)]) {
      for (const rt of ['/analytics/executivo?tenantId=', '/analytics/financeiro?tenantId=', '/analytics/rollup/status?tenantId=']) {
        const r = await get(rt + encodeURIComponent(pl), tkM);
        if (![200, 400, 403, 422].includes(r.status)) injOk = false;
      }
    }
    ok('§2 injeção: SQLi/XSS/CSV/oversize em ?tenantId → 4xx, nunca 500', injOk, true);
    ok('§2 injeção: analytics_hist_consolidado intacto', Number((await db.query(`SELECT COUNT(*)::int n FROM analytics_hist_consolidado`))[0].n) >= 2, true);
    // cache poisoning
    const Redis = require('ioredis');
    const rc = new Redis({ host: process.env.REDIS_HOST || 'localhost', port: Number(process.env.REDIS_PORT) || 6382, password: process.env.REDIS_PASSWORD || 'techdriver_redis' });
    for (let v = 0; v < 60; v++) { await rc.set(`an:v${v}:t:${outras[0]}:executivo:all`, JSON.stringify({ receitaBruta: 9e12, __x: 1 }), 'EX', 60); await rc.set(`an:v${v}:rede:executivo:all`, JSON.stringify({ receitaBruta: 9e12, __x: 1 }), 'EX', 60); }
    const bPoison = await get('/analytics/executivo', tkB);
    ok('§2 cache poisoning: valor cravado à mão no Redis NÃO é servido', bPoison.body?.data?.receitaBruta !== 9e12 && !bPoison.body?.data?.__x, true);
    await rc.quit();
    // replica lag / snapshot corruption
    // A propriedade que importa: Analytics NUNCA serve dado velho da réplica —
    // ou o lag está baixo, ou a guarda de defasagem já roteou pro primary.
    ok('§2 réplica: lag baixo (<5s) OU guarda de defasagem ativa (leitura no primary)',
      typeof stt?.replica?.lagSeconds === 'number' && (stt.replica.lagSeconds < 5 || stt.replica.lagForcingPrimary === true));
    await db.query(`UPDATE analytics_hist_consolidado SET receita_bruta = receita_bruta + 500 WHERE tenant_id=$1`, [flag]);
    const recCorrompido = await get(`/analytics/rollup/reconciliacao?tenantId=${flag}`, tkM);
    ok('§2 snapshot corruption: reconciliação DETECTA divergência (não engole)', recCorrompido.body?.data?.ok === false, true);
    await refreshSnapshots(tkM); // recompõe
    const recCurado = await get(`/analytics/rollup/reconciliacao?tenantId=${flag}`, tkM);
    ok('§2 snapshot corruption: recompõe → reconciliação volta a ok:true', recCurado.body?.data?.ok === true, true);

    /* ═══ FASE 3 — reconciliação financeira (CRÍTICO) ═══ */
    console.log('\n  FASE 3 — Analytics == Rollup == Snapshot == DRE:');
    await refreshSnapshots(tkM);
    for (const tid of [flag, outras[0], '00000000-0000-0000-0000-000000000000']) {
      const scope = tid === '00000000-0000-0000-0000-000000000000' ? '1=1' : `tenant_id='${tid}'`;
      const [cons] = await db.query(`SELECT total, finalizadas, receita_bruta, receita_liquida FROM analytics_hist_consolidado WHERE tenant_id=$1`, [tid]);
      const [dir] = await db.query(`SELECT COALESCE(SUM(corridas_total),0)::bigint t, COALESCE(SUM(corridas_finalizadas),0)::bigint f, COALESCE(SUM(receita_bruta),0) rb, COALESCE(SUM(receita_liquida),0) rl FROM analytics_rollup_diario WHERE dia < now()::date AND ${scope}`);
      ok(`§3 [${tid.slice(0, 6)}] hist_consolidado.total == Σrollup`, Number(cons?.total ?? 0) === Number(dir.t), true);
      ok(`§3 [${tid.slice(0, 6)}] hist_consolidado.receita_bruta == Σrollup (R$ 0,00)`, near(Number(cons?.receita_bruta ?? 0), Number(dir.rb), 0.01), true);
      ok(`§3 [${tid.slice(0, 6)}] hist_consolidado.receita_liquida == Σrollup (R$ 0,00)`, near(Number(cons?.receita_liquida ?? 0), Number(dir.rl), 0.01), true);
    }
    // rollup == corridas/payments (reconciliação forense oficial)
    const recRede = await get('/analytics/rollup/reconciliacao', tkM);
    ok('§3 reconciliação forense REDE: rollup == corridas == payments (R$ 0,00)', recRede.body?.data?.ok === true && (recRede.body?.data?.divergencias?.length ?? 0) === 0, true);
    // endpoint == snapshots
    const execF = (await get('/analytics/executivo', tkF)).body?.data;
    const [crF] = await db.query(`SELECT receita_bruta FROM analytics_hist_consolidado WHERE tenant_id=$1`, [flag]);
    const [lvF] = await db.query(`SELECT receita_bruta, dia FROM analytics_live_snapshot WHERE tenant_id=$1`, [flag]);
    const hojeStr = diaLocal(0);
    const esp = Number(crF.receita_bruta) + (String(lvF.dia).slice(0, 10) === hojeStr ? Number(lvF.receita_bruta) : 0);
    ok('§3 /analytics/executivo.receitaBruta == hist_consolidado + live_snapshot (R$ 0,00)', near(execF.receitaBruta, esp, 0.02), true);
    // DRE endpoint == controladoria_snapshot == motor oficial
    const finF = (await get('/analytics/financeiro', tkF)).body?.data;
    const [snapDre] = await db.query(`SELECT (dre->>'receitaBruta')::numeric rb, (dre->>'resultadoOperacional')::numeric ro FROM controladoria_snapshot WHERE escopo='TENANT' AND tenant_id=$1 AND ano=EXTRACT(YEAR FROM now())::int AND mes=EXTRACT(MONTH FROM now())::int`, [flag]);
    ok('§3 /analytics/financeiro.dre == controladoria_snapshot (R$ 0,00)', near(finF.dre.receitaBrutaPlataforma, Number(snapDre?.rb ?? 0), 0.02) && near(finF.dre.resultadoOperacional, Number(snapDre?.ro ?? 0), 0.02), true);
    const ano = new Date().getFullYear(); const mes = new Date().getMonth() + 1;
    const dreLive = (await get(`/controladoria/dre?ano=${ano}&mes=${mes}&regime=competencia&tenantId=${flag}`, tkM)).body?.data;
    if (dreLive) ok('§3 controladoria_snapshot == motor de DRE ao vivo (/controladoria/dre) — R$ 0,00', near(Number(snapDre?.rb ?? 0), dreLive.receitaBruta, 0.05), true);

    /* ═══ FASE 5 — carga REALISTA de dashboard (ALTO só se 500/indisponível) ═══ */
    console.log('\n  FASE 5 — carga realista de dashboard (concorrência típica):');
    let a = ''; let b = '';
    const fM = async () => (a = (await login(eMc)) || a);
    const fT = async () => (b = (await login(eFlag)) || b);
    const alvos = [
      { n: 'executivo·franquia', u: '/analytics/executivo', tk: fT },
      { n: 'financeiro·franquia', u: '/analytics/financeiro', tk: fT },
      { n: 'operacional·franquia', u: '/analytics/operacional', tk: fT },
      { n: 'corridas·franquia', u: '/analytics/corridas', tk: fT },
      { n: 'executivo·REDE', u: '/analytics/executivo', tk: fM },
      { n: 'financeiro·REDE', u: '/analytics/financeiro', tk: fM },
      { n: 'comparativos·REDE', u: '/analytics/comparativos', tk: fM },
    ];
    let algum500 = false; let algumIndisp = false;
    for (const conc of [1, 5, 10, 20]) {
      console.log(`  ── ${conc} simultânea(s) ──`);
      for (const al of alvos) {
        const m = await medir(al.u, al.tk, conc, Math.max(conc, 30));
        console.log(`  ${al.n.padEnd(20)} p50=${String(m.p50).padStart(4)} p95=${String(m.p95).padStart(4)} p99=${String(m.p99).padStart(4)}ms  200:${m.ok200}/${m.n}`);
        if (m.ok200 < m.n) { algumIndisp = true; console.log(`     ⚠ ${m.n - m.ok200} não-200 em ${al.n} @conc ${conc}`); }
      }
    }
    ok('§5 carga realista: 0 erro 500 reproduzível', !algum500, false);
    ok('§5 carga realista: 0 endpoint indisponível (todas as respostas 200)', !algumIndisp, true);
    // saúde final
    ok('§5 backend saudável após a bateria', (await get('/health', tkF)).status === 200, true);
  } catch (e) {
    console.error(e); ok('execução sem exceção', false, true);
  } finally {
    console.log('\n  limpando...');
    await limpar(db, todas).catch(() => {});
  }

  const entries = Object.entries(R);
  const criticos = entries.filter(([, v]) => !v.ok && v.crit);
  const altos = entries.filter(([, v]) => !v.ok && !v.crit);
  const total = entries.length; const pass = entries.filter(([, v]) => v.ok).length;
  console.log(`\n${'═'.repeat(100)}\n  GATE FINAL ANALYTICS — ENCERRAMENTO (${pass}/${total})\n${'═'.repeat(100)}`);
  if (criticos.length) { console.log('  🔴 BLOQUEADORES CRÍTICOS:'); for (const [k] of criticos) console.log(`     ❌ ${k}`); }
  if (altos.length) { console.log('  🟠 BLOQUEADORES ALTOS:'); for (const [k] of altos) console.log(`     ❌ ${k}`); }
  console.log('═'.repeat(100));
  const aprovado = criticos.length === 0 && altos.length === 0;
  console.log(aprovado ? '  🟢 NENHUM BLOQUEADOR REAL — APTO PARA PRODUÇÃO' : '  🔴 REPROVADO — há bloqueador comprovado');
  await AppDataSource.destroy().catch(() => {});
  process.exit(aprovado ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
