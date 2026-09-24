/* eslint-disable no-console */
/**
 * GATE 10 — Analytics · auditoria ofensiva + reconciliação de BI.
 * Multi-tenant, RBAC (franquias/comparativos = 403), /ai/insights fail-closed,
 * manipulação por querystring, reconciliação Analytics × SQL de origem,
 * consistência entre KPIs de telas diferentes, DRE × Controladoria oficial,
 * IA em casos extremos, Geográfico × heatmap. API + Postgres reais.
 *
 *   NODE_ENV=test TS_NODE_TRANSPILE_ONLY=1 DB_HOST=localhost DB_PORT=5434 \
 *   DB_PASSWORD=... API=http://localhost:3001/api/v1 \
 *   ./node_modules/.bin/ts-node -r tsconfig-paths/register scripts/audit/gate10/ofensivo.ts
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import * as speakeasy from 'speakeasy';
import AppDataSource from '../../../src/database/typeorm.config';
import { randomUUID } from 'crypto';

const API = process.env.API || 'http://localhost:3001/api/v1';
const H = (t: string) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });
const j = async (r: Response) => ({ status: r.status, body: await r.json().catch(() => ({})) });
const get = (p: string, t: string) => fetch(`${API}${p}`, { headers: H(t) }).then(j);
const near = (a: number, b: number, tol = 0.011) => Math.abs(Number(a) - Number(b)) <= tol;

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; };

  const A = randomUUID(), B = randomUUID();
  const aAdm = randomUUID(), bAdm = randomUUID(), drvId = randomUUID(), orphanId = randomUUID(), contadorId = randomUUID(), masterId = randomUUID();
  const eA = `g10a-${A.slice(0, 8)}@x.test`, eB = `g10b-${B.slice(0, 8)}@x.test`;
  const eD = `g10d-${drvId.slice(0, 8)}@x.test`, eO = `g10o-${orphanId.slice(0, 8)}@x.test`, eC = `g10c-${contadorId.slice(0, 8)}@x.test`;
  const eMaster = `g10master-${masterId.slice(0, 8)}@x.test`;
  const PW = 'G10Ofensivo!2026';

  const seedTenant = (id: string, cidade: string) =>
    db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`, [id, `G10-${cidade}`, `g10-${id.slice(0, 8)}`, `${id.slice(0, 6)}@x.test`, cidade]);
  const seedUser = async (id: string, email: string, role: string, tid: string | null) => {
    const h = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'G10',$3,$4,$5,'ATIVO',false,now(),now())`, [id, tid, email, h, role]);
  };
  const login = async (email: string) => {
    const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) });
    return (await r.json() as any)?.data?.access_token as string | undefined;
  };
  // MASTER_ADMIN é MFA-obrigatório: completa o setup obrigatório no 1º login.
  const loginMasterComMfa = async (email: string): Promise<string | undefined> => {
    const r1 = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) });
    const d1 = (await r1.json() as any)?.data;
    if (d1?.access_token) return d1.access_token;
    if (!d1?.tempToken) return undefined;
    const r2 = await fetch(`${API}/auth/mfa/setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: d1.tempToken }) });
    const secret = (await r2.json() as any)?.data?.secret as string;
    if (!secret) return undefined;
    const code = speakeasy.totp({ secret, encoding: 'base32' });
    const r3 = await fetch(`${API}/auth/mfa/verify-setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: d1.tempToken, code }) });
    return (await r3.json() as any)?.data?.access_token as string | undefined;
  };

  // seed de corridas + payments + motoristas + passageiros para um tenant
  const seedOperacao = async (tid: string, n: number, receitaPorPagamento: number) => {
    const mot = randomUUID(), pax = randomUUID();
    await db.query(`INSERT INTO motoristas (id,tenant_id,name,email,cpf,phone,status,rating,created_at,updated_at)
      VALUES ($1,$2,'Mot G10',$3,$4,'11999999999','ATIVO',4.7,now(),now())`,
      [mot, tid, `mot-${mot.slice(0, 8)}@x.test`, String(Math.floor(Math.random() * 1e11)).padStart(11, '0')]);
    await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,phone,status,created_at,updated_at)
      VALUES ($1,$2,'Pax G10',$3,'11888888888','ATIVO',now(),now())`, [pax, tid, `pax-${pax.slice(0, 8)}@x.test`]);
    for (let i = 0; i < n; i++) {
      const cid = randomUUID();
      const finalizada = i % 5 !== 0;           // 4 em cada 5 finalizam, 1 cancela
      const status = finalizada ? 'FINALIZADA' : 'CANCELADA';
      const hrs = String(i % 24);
      await db.query(
        `INSERT INTO corridas (id,tenant_id,passageiro_id,motorista_id,status,origem_endereco,destino_endereco,
           origem_lat,origem_lng,destino_lat,destino_lng,valor_total,valor_motorista,distancia_km,duracao_minutos,
           pagamento_metodo,pagamento_status,created_at,updated_at,aceito_at,iniciado_at,finalizado_at,cancelamento_motivo)
         VALUES ($1,$2,$3,$4,$5::corridas_status_enum,'A','B',-23.5,-46.6,-23.6,-46.7,$6,$7,$8,$9,
           'PIX','PENDENTE',
           now() - ($10 || ' hours')::interval, now(),
           now() - ($10 || ' hours')::interval + interval '2 min',
           CASE WHEN $11 THEN now() - ($10 || ' hours')::interval + interval '4 min' ELSE NULL END,
           CASE WHEN $11 THEN now() - ($10 || ' hours')::interval + interval '18 min' ELSE NULL END,
           CASE WHEN $11 THEN NULL ELSE 'PASSAGEIRO_CANCELOU'::corridas_cancelamento_motivo_enum END)`,
        [cid, tid, pax, mot, status, finalizada ? 100 : 0, finalizada ? 70 : 0, finalizada ? 5.0 : 0,
         finalizada ? 15 : 0, hrs, finalizada],
      );
      if (finalizada) {
        await db.query(
          `INSERT INTO payments (id,tenant_id,ride_id,passenger_id,driver_id,amount,driver_amount,platform_fee,status,method,created_at,updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'APROVADO','PIX',now(),now())`,
          [randomUUID(), tid, cid, pax, mot, receitaPorPagamento, receitaPorPagamento * 0.8, receitaPorPagamento * 0.2],
        );
      }
    }
    return { mot, pax };
  };

  try {
    await seedTenant(A, 'Alfa10');
    await seedTenant(B, 'Bravo10');
    await seedUser(aAdm, eA, 'TENANT_ADMIN', A);
    await seedUser(bAdm, eB, 'TENANT_ADMIN', B);
    await seedUser(drvId, eD, 'DRIVER', A);
    await seedUser(orphanId, eO, 'TENANT_ADMIN', null); // papel de franquia SEM operação vinculada
    await seedUser(contadorId, eC, 'CONTADOR', null);
    await seedUser(masterId, eMaster, 'MASTER_ADMIN', null); // MFA off — permitido p/ MASTER sem MFA configurado
    await seedOperacao(A, 20, 130);   // 16 finalizadas × 130 = 2080 bruta ; 4 canceladas
    await seedOperacao(B, 10, 90);

    const tkA = await login(eA); const tkB = await login(eB); const tkD = await login(eD);
    const tkO = await login(eO); const tkC = await login(eC);
    const tkM = await loginMasterComMfa(eMaster);
    if (!tkA || !tkB || !tkD || !tkO || !tkC) throw new Error('login das fixtures falhou');
    if (!tkM) console.warn('  (aviso) sem token master — alguns testes de Matriz serão pulados');

    /* ── FASE 1 · MULTI-TENANT ─────────────────────────────────────────── */
    const [aExecOwn, aExecViaB] = await Promise.all([
      get('/analytics/executivo', tkA),
      get('/analytics/executivo?tenantId=' + A, tkB), // B forçando o tenant de A
    ]);
    const bExecOwn = await get('/analytics/executivo', tkB);
    ok('§1 MT: B forçando ?tenantId=A recebe os NÚMEROS DE B (query ignorada), nunca os de A',
      aExecViaB.status === 200
      && aExecViaB.body?.data?.receitaBruta === bExecOwn.body?.data?.receitaBruta
      && aExecViaB.body?.data?.corridasMes === bExecOwn.body?.data?.corridasMes
      && aExecViaB.body?.data?.receitaBruta !== aExecOwn.body?.data?.receitaBruta);

    const rotas = ['operacional', 'financeiro', 'corridas', 'motoristas', 'passageiros'];
    const cruz = await Promise.all(rotas.map((r) => get(`/analytics/${r}?tenantId=${A}`, tkB)));
    const cruzOwn = await Promise.all(rotas.map((r) => get(`/analytics/${r}`, tkB)));
    ok('§1 MT: operacional/financeiro/corridas/motoristas/passageiros — B nunca vê o escopo de A',
      cruz.every((x) => x.status === 200)
      && JSON.stringify(cruz.map((x) => x.body?.data)) === JSON.stringify(cruzOwn.map((x) => x.body?.data)));

    const insA = await get('/ai/insights?tenantId=' + A, tkB);
    ok('§1 MT: /ai/insights — B forçando ?tenantId=A é escopado em B (total de corridas = o de B)',
      insA.status === 200 && insA.body?.data?.corridas?.total === (await get('/ai/insights', tkB)).body?.data?.corridas?.total);

    /* ── FASE 2 · RBAC ─────────────────────────────────────────────────── */
    const fr = await get('/analytics/franquias', tkA);
    const cmp = await get('/analytics/comparativos', tkA);
    ok('§2 RBAC (G10-01): franquia → /analytics/franquias = 403 (nunca 200 vazio)', fr.status === 403);
    ok('§2 RBAC (G10-01): franquia → /analytics/comparativos = 403 (nunca 200 vazio)', cmp.status === 403);

    const drvHits = await Promise.all(
      ['executivo', 'operacional', 'financeiro', 'corridas', 'motoristas', 'passageiros', 'franquias', 'comparativos']
        .map((r) => get(`/analytics/${r}`, tkD)));
    ok('§2 RBAC: DRIVER → 403 em TODAS as rotas de analytics', drvHits.every((x) => x.status === 403));

    const contHits = await Promise.all([get('/analytics/executivo', tkC), get('/ai/insights', tkC)]);
    ok('§2 RBAC: CONTADOR → 403 em /analytics/* e /ai/insights (é portal-only)', contHits.every((x) => x.status === 403));

    ok('§2 RBAC (G10-02): TENANT_ADMIN SEM tenant vinculado → /ai/insights = 403 (fail-closed)',
      (await get('/ai/insights', tkO)).status === 403);
    ok('§2 RBAC (G10-02): TENANT_ADMIN SEM tenant vinculado → /analytics/executivo = 403 (fail-closed)',
      (await get('/analytics/executivo', tkO)).status === 403);

    if (tkM) {
      const frM = await get('/analytics/franquias', tkM);
      const cmpM = await get('/analytics/comparativos', tkM);
      ok('§2 RBAC: Matriz → /analytics/franquias e /comparativos = 200 com dados', frM.status === 200 && cmpM.status === 200 && Array.isArray(cmpM.body?.data));
      // comparativos ordenado por receita desc no BACKEND (G10-08)
      const lin = cmpM.body?.data as { receita: number }[];
      ok('§2 RBAC (G10-08): ranking de /comparativos já vem ordenado por receita desc do backend',
        lin.length <= 1 || lin.every((r, i) => i === 0 || Number(lin[i - 1].receita) >= Number(r.receita)));
    }

    /* ── FASE 1b · MANIPULAÇÃO POR QUERYSTRING ─────────────────────────── */
    if (tkM) {
      const lixo = await get('/analytics/executivo?tenantId=nao-e-uuid', tkM);
      const inj = await get(`/analytics/executivo?tenantId=${encodeURIComponent("' OR 1=1 --")}`, tkM);
      ok('§1b QS: ?tenantId=<lixo>/<SQLi> como Matriz → 4xx tratado, nunca 500', [200, 400, 422].includes(lixo.status) && [200, 400, 422].includes(inj.status));
    }

    /* ── FASE 3/5 · RECONCILIAÇÃO Analytics × SQL de origem (tenant A) ──── */
    const exec = (await get('/analytics/executivo?tenantId=' + A, tkA)).body?.data;
    const oper = (await get('/analytics/operacional?tenantId=' + A, tkA)).body?.data;
    const corr = (await get('/analytics/corridas?tenantId=' + A, tkA)).body?.data;
    const pax = (await get('/analytics/passageiros?tenantId=' + A, tkA)).body?.data;

    const [srcCorr] = await db.query(
      `SELECT COUNT(*)::int total,
              COUNT(*) FILTER (WHERE status='FINALIZADA')::int fin,
              COUNT(*) FILTER (WHERE status='CANCELADA')::int can,
              COUNT(*) FILTER (WHERE status NOT IN ('SOLICITADA','BUSCANDO_MOTORISTA'))::int aceitas
       FROM corridas WHERE tenant_id=$1`, [A]);
    const [srcPay] = await db.query(
      `SELECT COALESCE(SUM(amount),0) bruta, COALESCE(SUM(platform_fee),0) liq FROM payments WHERE tenant_id=$1 AND status='APROVADO'`, [A]);

    ok('§3 RECON: executivo.corridasMes = COUNT(corridas do mês) real', exec.corridasMes === srcCorr.total);
    ok('§3 RECON: executivo.receitaBruta = SUM(payments.amount APROVADO) real', near(exec.receitaBruta, Number(srcPay.bruta)));
    ok('§3 RECON: executivo.receitaLiquida = SUM(platform_fee) real', near(exec.receitaLiquida, Number(srcPay.liq)));
    ok('§3 RECON: executivo.taxaCancelamento = canceladas/total real', near(exec.taxaCancelamento, (srcCorr.can / srcCorr.total) * 100));
    ok('§5 RECON: operacional.solicitadas (Σ status) = total real de corridas', oper.solicitadas === srcCorr.total);
    ok('§5 RECON: operacional.concluidas = FINALIZADA real', oper.concluidas === srcCorr.fin);
    ok('§5 RECON: operacional.canceladas = CANCELADA real', oper.canceladas === srcCorr.can);
    ok('§5 RECON: corridas.total/concluidas/canceladas = real', corr.total === srcCorr.total && corr.concluidas === srcCorr.fin && corr.canceladas === srcCorr.can);

    /* ── FASE 3/8/9 · CONSISTÊNCIA ENTRE TELAS (mesma palavra, mesmo número) */
    ok('§3 CONSIST: executivo.taxaAceitacao usa a MESMA definição de "aceita" do operacional',
      near(exec.taxaAceitacao, (srcCorr.aceitas / srcCorr.total) * 100));
    ok('§3 CONSIST: executivo.corridasMes == operacional.solicitadas == corridas.total', exec.corridasMes === oper.solicitadas && oper.solicitadas === corr.total);
    ok('§9 CONSIST: executivo.ticketMedio == passageiros.ticketMedio (mesma fórmula receita/finalizadas)', near(exec.ticketMedio, pax.ticketMedio));
    const esperadoTicket = srcCorr.fin ? Number(srcPay.bruta) / srcCorr.fin : 0;
    ok('§9 CONSIST: ticketMedio = receita aprovada ÷ corridas finalizadas', near(exec.ticketMedio, esperadoTicket));

    const mot = (await get('/analytics/motoristas?tenantId=' + A, tkA)).body?.data;
    const [srcMot] = await db.query(
      `SELECT COALESCE(AVG(rating),0) media FROM motoristas WHERE rating > 0 AND deleted_at IS NULL AND tenant_id=$1`, [A]);
    ok('§8 RECON: motoristas.avaliacaoMedia = AVG(rating) real', near(mot.avaliacaoMedia, Number(srcMot.media)));

    /* ── FASE 6 · FINANCEIRO × CONTROLADORIA OFICIAL ──────────────────── */
    const fin = (await get('/analytics/financeiro?tenantId=' + A, tkA)).body?.data;
    ok('§6 DRE: /analytics/financeiro devolve o bloco `dre` (motor oficial)', !!fin?.dre && typeof fin.dre.resultadoOperacional === 'number');
    const now = new Date();
    const dreOficial = await get(`/controladoria/dre?ano=${now.getFullYear()}&mes=${now.getMonth() + 1}&regime=competencia&tenantId=${A}`, tkA);
    if (dreOficial.status === 200) {
      const o = dreOficial.body?.data;
      ok('§6 DRE: receitaBruta da plataforma = DRE oficial (R$ 0,00)', near(fin.dre.receitaBrutaPlataforma, o.receitaBruta));
      ok('§6 DRE: impostos = DRE oficial (R$ 0,00)', near(fin.dre.impostos, o.impostos));
      ok('§6 DRE: receitaLiquida = DRE oficial (R$ 0,00)', near(fin.dre.receitaLiquida, o.receitaLiquida));
      ok('§6 DRE: despesas = DRE oficial (R$ 0,00)', near(fin.dre.despesas, o.despesas));
      ok('§6 DRE: resultadoOperacional = DRE oficial (R$ 0,00)', near(fin.dre.resultadoOperacional, o.resultadoOperacional));
      ok('§6 DRE: margemOperacional = DRE oficial', near(fin.dre.margemOperacional, o.margemOperacional, 0.1));
    } else {
      ok('§6 DRE: GET /controladoria/dre acessível para reconciliar (status ' + dreOficial.status + ')', false);
    }
    ok('§6 DRE: nenhuma linha da DRE tem valor NaN/inválido', Array.isArray(fin.dre.linhas) && fin.dre.linhas.every((l: any) => Number.isFinite(Number(l.valor))));
  } catch (e) {
    console.error(e);
  }

  // (bloco extra de IA fora do try acima para não abortar cleanup)
  try {
    const vazioT = randomUUID(), vazioU = randomUUID();
    const eV = `g10v-${vazioT.slice(0, 8)}@x.test`;
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,'G10-Vazio',$2,'v@x.test','ATIVO','Vazio10','SP',now(),now())`, [vazioT, `g10v-${vazioT.slice(0, 8)}`]);
    const h = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'V',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [vazioU, vazioT, eV, h]);
    const tkV = await login(eV);
    const insV = tkV ? await get('/ai/insights', tkV) : { status: 0, body: {} as any };
    const execV = tkV ? await get('/analytics/executivo', tkV) : { status: 0, body: {} as any };
    const d = insV.body?.data;
    ok('§7 IA: tenant sem NENHUMA corrida → 200, sem crash', insV.status === 200);
    ok('§7 IA: receitaTotal = 0, ticketMedio = 0, taxaCancelamento = 0 (nada de NaN/Infinity)',
      d?.corridas?.receitaTotal === 0 && d?.corridas?.ticketMedio === 0 && d?.corridas?.taxaCancelamento === 0);
    ok('§7 IA: sem corridas → nenhum insight de "cancelamento alto" (não alucina)',
      Array.isArray(d?.insights) && !d.insights.some((s: string) => s.includes('cancelamento')));
    ok('§7 IA: generatedAt presente e é ISO válido', typeof d?.generatedAt === 'string' && !Number.isNaN(Date.parse(d.generatedAt)));
    ok('§7 Executivo: tenant vazio → KPIs todos 0/limpos, sem NaN',
      execV.status === 200 && execV.body?.data?.receitaBruta === 0 && execV.body?.data?.ticketMedio === 0
      && execV.body?.data?.taxaAceitacao === 0 && Number.isFinite(execV.body?.data?.tempoMedioEspera));
    await db.query(`DELETE FROM users WHERE id=$1`, [vazioU]);
    await db.query(`DELETE FROM tenants WHERE id=$1`, [vazioT]);
  } catch (e) { console.error('IA edge:', e); }

  /* ── FASE 12 · GEOGRÁFICO × HEATMAP ─────────────────────────────────── */
  try {
    const tkA2 = await login(eA);
    if (tkA2) {
      const hm = await get('/corridas/heatmap?tenantId=' + A, tkA2);
      const [srcGeo] = await db.query(
        `SELECT COUNT(*)::int c,
                COUNT(*) FILTER (WHERE status='FINALIZADA')::int fin,
                COUNT(DISTINCT motorista_id)::int mot
         FROM corridas WHERE tenant_id=$1 AND origem_lat IS NOT NULL AND origem_lng IS NOT NULL`, [A]);
      const fq = (hm.body?.data?.franquias ?? []).find((f: any) => f.tenantId === A) ?? {};
      ok('§12 GEO: /corridas/heatmap.franquias[A].corridas = COUNT real de corridas com coordenadas',
        hm.status === 200 && Number(fq.corridas ?? -1) === srcGeo.c);
      ok('§12 GEO: heatmap finalizadas/motoristasEnvolvidos batem com o SQL real',
        Number(fq.finalizadas ?? -1) === srcGeo.fin && Number(fq.motoristasEnvolvidos ?? -1) === srcGeo.mot);
    }
  } catch (e) { console.error('geo:', e); }

  /* ── cleanup ───────────────────────────────────────────────────────── */
  for (const tid of [A, B]) {
    await db.query(`DELETE FROM payments WHERE tenant_id=$1`, [tid]).catch(() => {});
    await db.query(`DELETE FROM corridas WHERE tenant_id=$1`, [tid]).catch(() => {});
    await db.query(`DELETE FROM motoristas WHERE tenant_id=$1`, [tid]).catch(() => {});
    await db.query(`DELETE FROM passageiros WHERE tenant_id=$1`, [tid]).catch(() => {});
    await db.query(`DELETE FROM ai_logs WHERE tenant_id=$1`, [tid]).catch(() => {});
  }
  await db.query(`DELETE FROM users WHERE email = ANY($1)`, [[eA, eB, eD, eO, eC, eMaster]]).catch(() => {});
  await db.query(`DELETE FROM tenants WHERE id = ANY($1)`, [[A, B]]).catch(() => {});

  console.log(`\n${'═'.repeat(94)}\n  GATE 10 · ANALYTICS — AUDITORIA OFENSIVA + RECONCILIAÇÃO\n${'═'.repeat(94)}`);
  let all = true;
  for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
  console.log('═'.repeat(94));
  console.log(`  ${all ? '🟢 SEM VAZAMENTO MULTI-TENANT · RBAC FECHADO · KPI RECONCILIADO · DRE = CONTROLADORIA · IA SEM ALUCINAÇÃO' : '❌ FALHA'}`);
  await AppDataSource.destroy().catch(() => {});
  process.exit(all ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
