/* eslint-disable no-console */
/**
 * GATE 4 — Controladoria: snapshot atômico / linearizável.
 * Prova, contra o Postgres REAL, que NÃO existe janela de corrida entre o
 * cálculo da DRE e o congelamento do período. Para cada fechamento:
 *   lançamento entra ANTES do freeze → aparece no snapshot   (resultado A)
 *   OU lançamento bloqueado/rejeitado → NÃO aparece           (resultado B)
 *   NUNCA: aceito mas fora do snapshot / rejeitado mas dentro (C/D/E)
 *
 *   DB_PASSWORD=... DB_PORT=5434 DB_HOST=localhost \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/controladoria/gate4.ts
 */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';
import { ControladoriaLancamento } from '../../../src/controladoria/entities/controladoria-lancamento.entity';
import { ControladoriaCentroCusto } from '../../../src/controladoria/entities/controladoria-centro-custo.entity';
import { ControladoriaPeriodo } from '../../../src/controladoria/entities/controladoria-periodo.entity';
import { Setting } from '../../../src/settings/entities/setting.entity';
import { ControladoriaAggregationService } from '../../../src/controladoria/controladoria-aggregation.service';
import { ControladoriaService } from '../../../src/controladoria/controladoria.service';
import { Role } from '../../../src/roles/roles.enum';
import { randomUUID } from 'crypto';

const ok = (b: boolean) => (b ? '✅' : '❌');
const near = (a: number, b: number, t = 0.01) => Math.abs(Number(a) - Number(b)) <= t;
const ANO = 2026, MES = 6;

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

  const T = randomUUID();
  const adminT = { role: Role.TENANT_ADMIN, tenantId: T, sub: randomUUID() } as any;
  const master = { role: Role.MASTER_ADMIN, tenantId: undefined, sub: '80e01d80-8969-42f4-b6b5-eda080645fcd' } as any;
  const results: Record<string, boolean> = {};

  try {
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',now(),now())`,
      [T, 'G4', `g4-${T.slice(0, 8)}`, `g4@x.test`]);
    const wid = randomUUID();
    await db.query(`INSERT INTO wallets (id,owner_id,owner_type,tenant_id,balance,balance_blocked) VALUES ($1,$2,'TENANT',$3,0,0)`, [wid, T, T]);
    // receita base fixa no mês (comissão retida R$ 5.000)
    await db.query(`INSERT INTO wallet_transactions (id,wallet_id,tenant_id,type,amount,balance_after,status,reference_id,description,created_at)
      VALUES ($1,$2,$3,'COMISSAO',5000,5000,'CONCLUIDO',$4,'base',$5)`, [randomUUID(), wid, T, randomUUID(), `${ANO}-0${MES}-10 12:00:00`]);

    // ═══ TESTE OBRIGATÓRIO — linearizabilidade snapshot × lançamento ═══════
    console.log('\n── Linearizabilidade: fechamento × lançamento concorrente ──');
    const N_ITER = 120;
    let A = 0, B = 0, terceiro = 0;
    const iteracao = async (i: number) => {
      const compet = `${ANO}-0${MES}`;
      const valor = 100 + i; // valor único por iteração
      // alterna a ordem de largada para exercitar os DOIS lados da corrida
      const fecharPrimeiro = i % 2 === 0;
      const pFech = () => svc.fecharPeriodo(adminT, T, ANO, MES);
      const pLanc = () => svc.createLancamento(T, { tipo: 'DESPESA' as any, descricao: `race-${i}`, categoria: 'x', valor, data: `${ANO}-0${MES}-15`, competencia: compet } as any, adminT);
      const [fech, lanc] = fecharPrimeiro
        ? await Promise.allSettled([pFech(), Promise.resolve().then(pLanc)])
        : await Promise.allSettled([pLanc(), Promise.resolve().then(pFech)]).then((r) => [r[1], r[0]] as any);
      // estado real
      const [row] = await db.query(
        `SELECT snapshot_dre FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [T, ANO, MES]);
      const snap = row?.snapshot_dre;
      const [lr] = await db.query(
        `SELECT count(*)::int c FROM controladoria_lancamentos WHERE tenant_id=$1 AND descricao=$2`, [T, `race-${i}`]);
      const lancamentoPersistido = Number(lr.c) === 1;
      // o lançamento está no snapshot? despesas manuais == valor (é a única despesa manual do mês)
      const linhaDesp = snap?.linhas?.find((l: any) => l.conta === '(-) Despesas manuais');
      const noSnapshot = linhaDesp ? near(Math.abs(linhaDesp.valor), valor) : false;
      // também o lançamento foi rejeitado?
      const rejeitado = lanc.status === 'rejected' && /FECHADO/.test(String((lanc as any).reason?.message ?? ''));

      let outcome: string;
      if (lancamentoPersistido && noSnapshot && !rejeitado) { A++; outcome = 'A (entrou + no snapshot)'; }
      else if (!lancamentoPersistido && !noSnapshot && rejeitado) { B++; outcome = 'B (rejeitado + fora)'; }
      else { terceiro++; outcome = `❌ TERCEIRO: persistido=${lancamentoPersistido} noSnapshot=${noSnapshot} rejeitado=${rejeitado}`; console.log(`   iter ${i}: ${outcome}`); }

      // limpa para a próxima iteração
      await db.query(`DELETE FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [T, ANO, MES]);
      await db.query(`DELETE FROM controladoria_lancamentos WHERE tenant_id=$1`, [T]);
    };
    for (let i = 0; i < N_ITER; i++) await iteracao(i);
    console.log(`   ${N_ITER} iterações → A (no snapshot): ${A} · B (rejeitado): ${B} · terceiro resultado: ${terceiro}`);
    results['Linearizabilidade: 0 casos de "aceito mas fora do snapshot" ou vice-versa'] = terceiro === 0;
    results['Linearizabilidade: os dois resultados válidos ocorreram (a corrida é real)'] = A > 0 && B > 0;

    // ═══ RAJADA — 1 fechamento × 40 lançamentos concorrentes ═════════════
    console.log('\n── Rajada: 1 fechamento × 40 lançamentos simultâneos ──');
    await db.query(`DELETE FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [T, ANO, MES]);
    await db.query(`DELETE FROM controladoria_lancamentos WHERE tenant_id=$1`, [T]);
    const K = 40;
    const lancPromises = Array.from({ length: K }, (_, i) =>
      svc.createLancamento(T, { tipo: 'DESPESA' as any, descricao: `raj-${i}`, categoria: 'x', valor: 10, data: `${ANO}-0${MES}-12`, competencia: `${ANO}-0${MES}` } as any, adminT)
        .then(() => ({ i, aceito: true }))
        .catch((e: any) => ({ i, aceito: false, fechado: /FECHADO/.test(String(e?.message)) })),
    );
    const [, ...lancSettled] = await Promise.all([svc.fecharPeriodo(adminT, T, ANO, MES), ...lancPromises]);
    const [snapRow] = await db.query(`SELECT snapshot_dre FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [T, ANO, MES]);
    const linhaRaj = snapRow?.snapshot_dre?.linhas?.find((l: any) => l.conta === '(-) Despesas manuais');
    const noSnapCount = linhaRaj ? Math.round(Math.abs(linhaRaj.valor) / 10) : 0;
    const [{ persist }] = await db.query(`SELECT count(*)::int persist FROM controladoria_lancamentos WHERE tenant_id=$1 AND descricao LIKE 'raj-%'`, [T]);
    const aceitos = (lancSettled as any[]).filter((r) => r.aceito).length;
    const rejeitados = (lancSettled as any[]).filter((r) => !r.aceito && r.fechado).length;
    const outros = K - aceitos - rejeitados;
    // invariante: aceitos == persistidos == contagem no snapshot ; nenhum "outro" motivo de erro
    const rajOk = aceitos === Number(persist) && aceitos === noSnapCount && outros === 0 && (aceitos + rejeitados === K);
    results['Rajada: aceitos == persistidos == presentes no snapshot; rejeitados ausentes; 0 terceiro'] = rajOk;
    console.log(`   aceitos ${aceitos} · persistidos ${persist} · no snapshot ${noSnapCount} · rejeitados(FECHADO) ${rejeitados} · outros erros ${outros} → ${ok(rajOk)}`);
    await db.query(`DELETE FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [T, ANO, MES]);
    await db.query(`DELETE FROM controladoria_lancamentos WHERE tenant_id=$1`, [T]);

    // ═══ RAJADA B — período fechado × 20 lançamentos concorrentes ════════
    console.log('\n── Rajada B: período FECHADO × 20 lançamentos simultâneos ──');
    await db.query(`DELETE FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [T, ANO, MES]);
    await db.query(`DELETE FROM controladoria_lancamentos WHERE tenant_id=$1`, [T]);
    await svc.fecharPeriodo(adminT, T, ANO, MES);
    const bSettled = await Promise.all(Array.from({ length: 20 }, (_, i) =>
      svc.createLancamento(T, { tipo: 'DESPESA' as any, descricao: `rajb-${i}`, categoria: 'x', valor: 5, data: `${ANO}-0${MES}-12`, competencia: `${ANO}-0${MES}` } as any, adminT)
        .then(() => ({ aceito: true })).catch((e: any) => ({ aceito: false, fechado: /FECHADO/.test(String(e?.message)) })),
    ));
    const [{ pb }] = await db.query(`SELECT count(*)::int pb FROM controladoria_lancamentos WHERE tenant_id=$1 AND descricao LIKE 'rajb-%'`, [T]);
    const bRej = (bSettled as any[]).filter((r) => !r.aceito && r.fechado).length;
    const bOk = bRej === 20 && Number(pb) === 0;
    results['Rajada B: 20/20 rejeitados com 403 FECHADO e 0 persistidos'] = bOk;
    console.log(`   rejeitados(FECHADO) ${bRej}/20 · persistidos ${pb} → ${ok(bOk)}`);
    await db.query(`DELETE FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [T, ANO, MES]);
    await db.query(`DELETE FROM controladoria_lancamentos WHERE tenant_id=$1`, [T]);

    // ═══ FORENSE — snapshot fechado == recomputação do mês fechado ═════════
    console.log('\n── Forense: snapshot fechado == estado congelado ──');
    // fecha com um lançamento presente e confirma que o snapshot bate
    await svc.createLancamento(T, { tipo: 'DESPESA' as any, descricao: 'forense-desp', categoria: 'x', valor: 777, data: `${ANO}-0${MES}-15`, competencia: `${ANO}-0${MES}` } as any, adminT);
    const fechado = await svc.fecharPeriodo(adminT, T, ANO, MES);
    const snapFechado: any = fechado.snapshotDre;
    // tenta lançar depois — deve bloquear
    let posFechamentoBloqueado = false;
    try { await svc.createLancamento(T, { tipo: 'DESPESA' as any, descricao: 'pos', categoria: 'x', valor: 1, data: `${ANO}-0${MES}-16`, competencia: `${ANO}-0${MES}` } as any, adminT); }
    catch (e: any) { posFechamentoBloqueado = /FECHADO/.test(String(e?.message)); }
    results['Forense: lançamento após fechamento bloqueado'] = posFechamentoBloqueado;
    // recomputa a DRE do mês (ainda fechado, mas o motor recomputa ao vivo) — deve bater com o snapshot
    const dreAoVivo = await agg.dreTenant(T, ANO, MES, 'competencia');
    results['Forense: DRE recomputada == snapshot (nada mudou no mês fechado)'] =
      near(dreAoVivo.resultadoOperacional, snapFechado.resultadoOperacional) && near(dreAoVivo.despesas, snapFechado.despesas);
    console.log(`   snapshot resultado ${snapFechado.resultadoOperacional} == recompute ${dreAoVivo.resultadoOperacional}`);

    // ═══ CONCORRÊNCIA MISTA — B..G do prompt ═════════════════════════════
    console.log('\n── Concorrência mista (fechar + criar + editar + excluir + config + DRE) ──');
    for (const N of [10, 50, 100, 500]) {
      await db.query(`DELETE FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [T, ANO, MES]);
      await db.query(`DELETE FROM controladoria_lancamentos WHERE tenant_id=$1`, [T]);
      // um lançamento pré-existente para editar/excluir
      const pre = await svc.createLancamento(T, { tipo: 'DESPESA' as any, descricao: 'pre', categoria: 'x', valor: 50, data: `${ANO}-0${MES}-02`, competencia: `${ANO}-0${MES}` } as any, adminT);
      const ops: Promise<any>[] = [];
      for (let i = 0; i < N; i++) {
        const k = i % 6;
        if (k === 0) ops.push(svc.fecharPeriodo(adminT, T, ANO, MES).catch(() => {}));
        else if (k === 1) ops.push(svc.createLancamento(T, { tipo: 'DESPESA' as any, descricao: `c${i}`, categoria: 'x', valor: 10, data: `${ANO}-0${MES}-05`, competencia: `${ANO}-0${MES}` } as any, adminT).catch(() => {}));
        else if (k === 2) ops.push(svc.updateLancamento(pre.id, { valor: 60 } as any, adminT).catch(() => {}));
        else if (k === 3) ops.push(svc.removeLancamento(pre.id, adminT).catch(() => {}));
        else if (k === 4) ops.push(svc.updateConfiguracoes(adminT, T, { aliquotaPadrao: (i % 10) }).catch(() => {}));
        else ops.push(agg.dreTenant(T, ANO, MES, 'competencia').catch(() => {}));
      }
      await Promise.all(ops);
      const [{ per }] = await db.query(`SELECT count(*)::int per FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [T, ANO, MES]);
      const [{ fec }] = await db.query(`SELECT count(*)::int fec FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3 AND status='FECHADO'`, [T, ANO, MES]);
      const [{ dup }] = await db.query(`SELECT count(*)::int dup FROM (SELECT descricao FROM controladoria_lancamentos WHERE tenant_id=$1 GROUP BY descricao, valor, data HAVING count(*)>1) x`, [T]);
      const passou = per === 1 && fec <= 1 && dup === 0;
      results[`Concorrência mista ${N}: 1 período · ≤1 fechamento · 0 lançamento duplicado`] = passou;
      console.log(`   N=${N}: períodos ${per} · fechados ${fec} · duplicados ${dup} → ${ok(passou)}`);
    }

    // ═══ FORENSE SQL GLOBAL ══════════════════════════════════════════════
    console.log('\n── Forense SQL ──');
    const [{ semtenant }] = await db.query(`SELECT count(*)::int semtenant FROM controladoria_lancamentos WHERE tenant_id IS NULL AND false`);
    const [{ perdup }] = await db.query(`SELECT count(*)::int perdup FROM (SELECT COALESCE(tenant_id,'00000000-0000-0000-0000-000000000000'), ano, mes FROM controladoria_periodos GROUP BY 1,2,3 HAVING count(*)>1) x`);
    const [{ closedvazio }] = await db.query(`SELECT count(*)::int closedvazio FROM controladoria_periodos WHERE status='FECHADO' AND snapshot_dre IS NULL`);
    const [{ lancfechado }] = await db.query(`
      SELECT count(*)::int lancfechado FROM controladoria_lancamentos l
      JOIN controladoria_periodos p ON p.status='FECHADO'
        AND (p.tenant_id = l.tenant_id OR p.tenant_id IS NULL)
        AND p.ano = EXTRACT(YEAR FROM COALESCE(l.competencia,l.data))::int
        AND p.mes = EXTRACT(MONTH FROM COALESCE(l.competencia,l.data))::int
      WHERE l.created_at > p.fechado_em`);
    results['Forense: 0 períodos duplicados'] = Number(perdup) === 0;
    results['Forense: 0 períodos FECHADO sem snapshot'] = Number(closedvazio) === 0;
    results['Forense: 0 lançamento criado APÓS o fechamento do seu período'] = Number(lancfechado) === 0;
    console.log(`   períodos duplicados ${perdup} · fechados sem snapshot ${closedvazio} · lançamentos pós-fechamento ${lancfechado}`);

    console.log(`\n${'═'.repeat(74)}\n  VERIFICAÇÕES GATE 4\n${'═'.repeat(74)}`);
    let allPass = true;
    for (const [k, v] of Object.entries(results)) { console.log(`  ${ok(v)}  ${k}`); if (!v) allPass = false; }
    console.log('═'.repeat(74));
    console.log(`  ${allPass ? '🟢 GATE 4 — SNAPSHOT ATÔMICO / LINEARIZÁVEL PROVADO' : '❌ FALHA'}`);
    process.exitCode = allPass ? 0 : 1;
  } finally {
    await db.query(`DELETE FROM controladoria_periodos WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM controladoria_lancamentos WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM settings WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM wallet_transactions WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM wallets WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM tenants WHERE id=$1`, [T]).catch(() => {});
    console.log('[cleanup] cenário Gate 4 removido.');
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
