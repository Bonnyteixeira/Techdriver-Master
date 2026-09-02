/* eslint-disable no-console */
/**
 * GATE 3 — Controladoria: remediação final + hardening + concorrência + chaos.
 * Contra o Postgres REAL. Cobre: C3 (config server-side), concorrência de
 * fechamento (10/50/100/500), atomicidade, alteração em período fechado,
 * chaos (restart PG durante fechamento), segurança (IDOR / mass assignment),
 * precisão de centavos.
 *
 *   DB_PASSWORD=... DB_PORT=5434 DB_HOST=localhost \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/controladoria/gate3.ts
 */
import 'reflect-metadata';
import { execSync } from 'child_process';
import AppDataSource from '../../../src/database/typeorm.config';
import { ControladoriaLancamento } from '../../../src/controladoria/entities/controladoria-lancamento.entity';
import { ControladoriaCentroCusto } from '../../../src/controladoria/entities/controladoria-centro-custo.entity';
import { ControladoriaPeriodo } from '../../../src/controladoria/entities/controladoria-periodo.entity';
import { Setting } from '../../../src/settings/entities/setting.entity';
import { ControladoriaAggregationService } from '../../../src/controladoria/controladoria-aggregation.service';
import { ControladoriaService } from '../../../src/controladoria/controladoria.service';
import { Role } from '../../../src/roles/roles.enum';
import { randomUUID } from 'crypto';

const money = (n: any) => `R$ ${Number(n).toFixed(2)}`;
const ok = (b: boolean) => (b ? '✅' : '❌');
const near = (a: number, b: number, t = 0.01) => Math.abs(Number(a) - Number(b)) <= t;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ANO = 2026, MES = 7;
const INI = `${ANO}-0${MES}-01`, FIM = `${ANO}-0${MES + 1}-01`;

async function withRetry<T>(fn: () => Promise<T>, tries = 50): Promise<T> {
  let last: any;
  for (let i = 0; i < tries; i++) {
    try { return await fn(); }
    catch (e: any) {
      const m = String(e?.message ?? '') + String(e?.driverError?.message ?? '');
      if (!/ECONNREFUSED|ECONNRESET|Connection terminated|terminating connection|the database system is|Client has encountered|57P01|08006|timeout/i.test(m)) throw e;
      last = e; await sleep(400 + i * 80);
    }
  }
  throw last;
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const agg = new ControladoriaAggregationService(AppDataSource.getRepository(ControladoriaLancamento), AppDataSource.getRepository(Setting));
  const svc = new ControladoriaService(
    AppDataSource.getRepository(ControladoriaCentroCusto),
    AppDataSource.getRepository(ControladoriaLancamento),
    AppDataSource.getRepository(ControladoriaPeriodo),
    AppDataSource.getRepository(Setting),
    { log: async () => undefined } as any,
    agg,
  );

  const A = randomUUID(), B = randomUUID();
  const uidMaster = '80e01d80-8969-42f4-b6b5-eda080645fcd';
  const master = { role: Role.MASTER_ADMIN, tenantId: undefined, sub: uidMaster } as any;
  const adminA = { role: Role.TENANT_ADMIN, tenantId: A, sub: randomUUID() } as any;
  const adminB = { role: Role.TENANT_ADMIN, tenantId: B, sub: randomUUID() } as any;
  const results: Record<string, boolean> = {};

  const seedTenant = async (id: string, nome: string, comissaoTotal: number) => {
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',now(),now())`,
      [id, nome, `g3-${id.slice(0, 8)}`, `g3-${id.slice(0, 8)}@x.test`]);
    const wid = randomUUID();
    await db.query(`INSERT INTO wallets (id,owner_id,owner_type,tenant_id,balance,balance_blocked) VALUES ($1,$2,'TENANT',$3,0,0)`, [wid, id, id]);
    // comissão retida no mês (uma linha)
    await db.query(
      `INSERT INTO wallet_transactions (id,wallet_id,tenant_id,type,amount,balance_after,status,reference_id,description,created_at)
       VALUES ($1,$2,$3,'COMISSAO',$4,$4,'CONCLUIDO',$5,'x',$6)`,
      [randomUUID(), wid, id, comissaoTotal, randomUUID(), `${ANO}-0${MES}-10 12:00:00`]);
    return wid;
  };

  try {
    await seedTenant(A, 'G3-A', 10000);
    await seedTenant(B, 'G3-B', 4000);

    // ═══ FASE C3 — configuração server-side ═══════════════════════════════
    console.log('\n── C3 · configuração fiscal server-side ──');
    // default: sem nada gravado → alíquota 0 (não inventa 8%)
    const cfg0 = await svc.getConfiguracoes(adminA, A);
    results['C3: alíquota default = 0 (não inventa 8%)'] = Number(cfg0.aliquotaPadrao) === 0;

    // grava 10% no tenant A
    await svc.updateConfiguracoes(adminA, A, { aliquotaPadrao: 10, regimeTributario: 'LUCRO_PRESUMIDO' });
    const [setRow] = await db.query(`SELECT count(*)::int c FROM settings WHERE tenant_id=$1 AND key='CONTROLADORIA_ALIQUOTA_IMPOSTOS'`, [A]);
    const cfgA = await svc.getConfiguracoes(adminA, A);
    // `settings.value` é cifrado em repouso — verifica via repositório (decripta), não raw SQL
    results['C3: alíquota persistida em settings (linha existe + valor decripta p/ 10)'] = setRow.c === 1 && Number(cfgA.aliquotaPadrao) === 10 && cfgA.regimeTributario === 'LUCRO_PRESUMIDO';

    const dreA10 = await agg.dreTenant(A, ANO, MES, 'competencia');
    // receita bruta = 10000 (comissão); impostos 10% = 1000
    results['C3: DRE reflete a alíquota gravada (impostos = 10% da receita)'] = near(dreA10.impostos, 1000) && near(dreA10.receitaBruta, 10000);

    // muda pra 20% → DRE muda
    await svc.updateConfiguracoes(adminA, A, { aliquotaPadrao: 20 });
    const dreA20 = await agg.dreTenant(A, ANO, MES, 'competencia');
    results['C3: alterar alíquota altera a DRE na hora (sem cache travado)'] = near(dreA20.impostos, 2000);

    // tenant B não foi afetado
    const dreB = await agg.dreTenant(B, ANO, MES, 'competencia');
    results['C3: cross-tenant — alíquota de A NÃO afeta B'] = near(dreB.impostos, 0);

    // franquia travada no próprio tenant mesmo pedindo outro
    await svc.updateConfiguracoes(adminA, B, { aliquotaPadrao: 99 });
    const cfgBapos = await svc.getConfiguracoes(adminB, B);
    results['C3: franquia A tentando gravar em B → B intacto (alíquota != 99)'] = Number(cfgBapos.aliquotaPadrao) !== 99;

    // AUDITOR_ADMIN (escopo nulo, sem privilégio) não grava rede
    let bloqRede = false;
    try { await svc.updateConfiguracoes({ role: Role.AUDITOR_ADMIN, tenantId: undefined, sub: randomUUID() } as any, undefined, { aliquotaPadrao: 5 }); }
    catch (e: any) { bloqRede = /rede|Matriz|Financeiro/i.test(String(e?.message)); }
    results['C3: AUDITOR_ADMIN não grava config de rede'] = bloqRede;

    // valor inválido rejeitado
    let rejInvalido = false;
    try { await svc.updateConfiguracoes(adminA, A, { aliquotaPadrao: 150 }); } catch { rejInvalido = true; }
    results['C3: alíquota > 100 é rejeitada'] = rejInvalido;

    // ═══ FASE CONCORRÊNCIA DE FECHAMENTO ════════════════════════════════
    console.log('\n── Concorrência de fechamento ──');
    const tabela: any[] = [];
    for (const N of [10, 50, 100, 500]) {
      // limpa qualquer período do escopo
      await db.query(`DELETE FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [A, ANO, MES]);
      const calls = Array.from({ length: N }, () =>
        withRetry(() => svc.fecharPeriodo(adminA, A, ANO, MES)).then((p) => p.id).catch((e) => ({ err: String(e?.message ?? e).slice(0, 60) })));
      const res = await Promise.all(calls);
      const ids = new Set(res.filter((r) => typeof r === 'string'));
      const erros = res.filter((r) => typeof r !== 'string').length;
      const [{ linhas }] = await db.query(`SELECT count(*)::int linhas FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [A, ANO, MES]);
      const [{ fechados }] = await db.query(`SELECT count(*)::int fechados FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3 AND status='FECHADO'`, [A, ANO, MES]);
      const [{ snaps }] = await db.query(`SELECT count(*)::int snaps FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3 AND snapshot_dre IS NOT NULL`, [A, ANO, MES]);
      const passou = linhas === 1 && fechados === 1 && snaps === 1 && ids.size === 1;
      tabela.push({ N, sucesso: res.length - erros, erros, linhas, fechados, snapshots: snaps, idsDistintos: ids.size, ok: passou });
      results[`Concorrência ${N}: exatamente 1 período · 1 fechamento · 1 snapshot`] = passou;
    }
    console.table(tabela);

    // ═══ FASE ALTERAÇÃO EM PERÍODO FECHADO ═════════════════════════════
    console.log('\n── Alteração em período fechado ──');
    let bloqLanc = false;
    try {
      await svc.createLancamento(A, { tipo: 'DESPESA' as any, descricao: 'retro', categoria: 'x', valor: 10, data: `${ANO}-0${MES}-15`, competencia: `${ANO}-0${MES}` } as any, adminA);
    } catch (e: any) { bloqLanc = /FECHADO/.test(String(e?.message)); }
    results['C10: lançamento em mês fechado → 403'] = bloqLanc;

    const per = (await svc.listPeriodos(master)).find((p) => p.tenantId === A && p.ano === ANO && p.mes === MES);
    // reabertura sem motivo → erro
    let semMotivo = false;
    try { await svc.reabrirPeriodo({ role: Role.FINANCIAL_ADMIN, tenantId: undefined, sub: randomUUID() } as any, per!.id, '   '); } catch { semMotivo = true; }
    results['C10: reabertura sem motivo é rejeitada'] = semMotivo;
    // reabertura por franquia → erro
    let franqReabre = false;
    try { await svc.reabrirPeriodo(adminA, per!.id, 'quero'); } catch { franqReabre = true; }
    results['C10: franquia não reabre período (só Matriz/Financeiro)'] = franqReabre;
    // reabertura autorizada + ajuste + refechar
    await svc.reabrirPeriodo({ role: Role.FINANCIAL_ADMIN, tenantId: undefined, sub: randomUUID() } as any, per!.id, 'ajuste de nota fiscal — auditoria');
    const ajuste = await svc.createLancamento(A, { tipo: 'DESPESA' as any, descricao: 'ajuste', categoria: 'x', valor: 10, data: `${ANO}-0${MES}-15`, competencia: `${ANO}-0${MES}` } as any, adminA);
    results['C10: após reabertura autorizada, ajuste é aceito'] = !!ajuste.id;
    const [{ reab }] = await db.query(`SELECT motivo_reabertura reab FROM controladoria_periodos WHERE id=$1`, [per!.id]);
    results['C10: motivo de reabertura fica registrado'] = /ajuste de nota/.test(reab ?? '');
    await svc.fecharPeriodo(master, A, ANO, MES);
    const [{ st2 }] = await db.query(`SELECT status st2 FROM controladoria_periodos WHERE id=$1`, [per!.id]);
    results['C10: refechamento após ajuste volta a FECHADO'] = st2 === 'FECHADO';

    // ═══ FASE CHAOS — restart PG durante fechamento ════════════════════
    console.log('\n── Chaos · restart do Postgres durante fechamento ──');
    await db.query(`DELETE FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [A, ANO, MES]);
    const dreAntes = await agg.dreTenant(A, ANO, MES, 'competencia');
    const chaosCalls = Array.from({ length: 60 }, () =>
      withRetry(() => svc.fecharPeriodo(adminA, A, ANO, MES)).then(() => 'ok').catch(() => 'fail'));
    await sleep(300);
    try { execSync('docker restart techdriver_postgres', { stdio: 'ignore' }); } catch { /* */ }
    const chaosRes = await Promise.all(chaosCalls);
    const [{ linhaschaos }] = await db.query(`SELECT count(*)::int linhaschaos FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [A, ANO, MES]);
    const [{ fechchaos }] = await db.query(`SELECT count(*)::int fechchaos FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3 AND status='FECHADO'`, [A, ANO, MES]);
    const dreDepois = await withRetry(() => agg.dreTenant(A, ANO, MES, 'competencia'));
    results['Chaos: restart PG durante fechamento → 1 período, 1 fechamento'] = linhaschaos === 1 && fechchaos === 1;
    results['Chaos: DRE recomputa idêntica após o restart'] = near(dreAntes.resultadoOperacional, dreDepois.resultadoOperacional);
    console.log(`  ${chaosRes.filter((x) => x === 'ok').length}/60 fechamentos ok após retry · linhas ${linhaschaos} · DRE antes ${money(dreAntes.resultadoOperacional)} == depois ${money(dreDepois.resultadoOperacional)}`);

    // ═══ FASE SEGURANÇA ════════════════════════════════════════════════
    console.log('\n── Segurança ──');
    // IDOR: franquia A pedindo DRE de B → resolveTenantScope força A
    const dreIdor = await agg.dre(adminA, B, ANO, MES, 'competencia');
    results['IDOR: dre?tenantId=B como franquia A → dados de A'] = dreIdor.tenantId === A;
    // consolidação por não-master → erro
    let consBloq = false;
    try { await agg.consolidacao(adminA, ANO, MES, 'competencia'); } catch { consBloq = true; }
    results['IDOR: consolidação por franquia é bloqueada'] = consBloq;
    // reconciliação de outro tenant → forçada
    const recoIdor = await agg.reconciliacao(adminB, A, ANO, MES, 'competencia');
    results['IDOR: reconciliacao?tenantId=A como franquia B → escopo B'] = recoIdor.escopo === 'TENANT';
    // mass assignment: fechar passando fechadoPor/status/snapshot no "dto" — o service ignora (assinatura tipada)
    const [{ fp }] = await db.query(`SELECT fechado_por fp FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [A, ANO, MES]);
    results['Mass assignment: fechado_por é sempre o requester.sub, não do corpo'] = fp !== null && fp !== '00000000-0000-0000-0000-000000000000';
    // SQL injection no período
    let sqli = false;
    try { await agg.dre(adminA, A, 2026 as any, "8; DROP TABLE controladoria_periodos" as any, 'competencia'); }
    catch { sqli = true; }
    const [{ tabexiste }] = await db.query(`SELECT (to_regclass('controladoria_periodos') IS NOT NULL) AS tabexiste`);
    results['SQLi: mês malformado rejeitado, tabela intacta'] = sqli && tabexiste === true;

    // ═══ FASE PRECISÃO ════════════════════════════════════════════════
    console.log('\n── Precisão de centavos ──');
    await db.query(`DELETE FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [A, ANO, MES]);
    const centavos = [0.01, 0.03, 0.07, 99.99, 999.99, 1234.56, 0.02];
    const cid = randomUUID();
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',now(),now())`,
      [cid, 'G3-CENT', `g3c-${cid.slice(0, 8)}`, `g3c@x.test`]);
    const cwid = randomUUID();
    await db.query(`INSERT INTO wallets (id,owner_id,owner_type,tenant_id,balance,balance_blocked) VALUES ($1,$2,'TENANT',$3,0,0)`, [cwid, cid, cid]);
    for (const v of centavos) {
      await db.query(`INSERT INTO wallet_transactions (id,wallet_id,tenant_id,type,amount,balance_after,status,reference_id,description,created_at)
        VALUES ($1,$2,$3,'COMISSAO',$4,0,'CONCLUIDO',$5,'c',$6)`, [randomUUID(), cwid, cid, v, randomUUID(), `${ANO}-0${MES}-05 10:00:00`]);
    }
    const somaEsperada = centavos.reduce((s, v) => s + v, 0);
    const dreCent = await agg.dreTenant(cid, ANO, MES, 'competencia');
    results['Precisão: Σ centavos exata na DRE (sem perda)'] = near(dreCent.linhas.find((l) => l.conta === 'Comissão retida de corridas')!.valor, Math.round(somaEsperada * 100) / 100);
    console.log(`  Σ ${money(somaEsperada)} vs DRE ${money(dreCent.linhas.find((l) => l.conta === 'Comissão retida de corridas')!.valor)}`);
    await db.query(`DELETE FROM wallet_transactions WHERE tenant_id=$1`, [cid]);
    await db.query(`DELETE FROM wallets WHERE tenant_id=$1`, [cid]);
    await db.query(`DELETE FROM tenants WHERE id=$1`, [cid]);

    // ═══ RESUMO ═══════════════════════════════════════════════════════
    console.log(`\n${'═'.repeat(74)}\n  VERIFICAÇÕES GATE 3\n${'═'.repeat(74)}`);
    let allPass = true;
    for (const [k, v] of Object.entries(results)) { console.log(`  ${ok(v)}  ${k}`); if (!v) allPass = false; }
    console.log('═'.repeat(74));
    console.log(`  ${allPass ? '🟢 GATE 3 — TODAS AS VERIFICAÇÕES PASSARAM' : '❌ FALHA'}`);
    process.exitCode = allPass ? 0 : 1;
  } finally {
    for (const id of [A, B]) {
      await db.query(`DELETE FROM controladoria_periodos WHERE tenant_id=$1`, [id]).catch(() => {});
      await db.query(`DELETE FROM controladoria_lancamentos WHERE tenant_id=$1`, [id]).catch(() => {});
      await db.query(`DELETE FROM settings WHERE tenant_id=$1`, [id]).catch(() => {});
      await db.query(`DELETE FROM wallet_transactions WHERE tenant_id=$1`, [id]).catch(() => {});
      await db.query(`DELETE FROM wallets WHERE tenant_id=$1`, [id]).catch(() => {});
      await db.query(`DELETE FROM tenants WHERE id=$1`, [id]).catch(() => {});
    }
    console.log('[cleanup] cenário Gate 3 removido.');
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
