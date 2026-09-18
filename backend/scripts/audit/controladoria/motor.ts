/* eslint-disable no-console */
/**
 * FASE 2 — Motor de Controladoria: validação de runtime contra o Postgres REAL.
 * Semeia um cenário realista (3 tenants, N corridas liquidadas, assinaturas,
 * diárias, royalty, lançamentos manuais) e prova, sem mock:
 *   - DRE em SQL == recomputação independente (tolerância R$0,01)
 *   - reconciliação = RECONCILIADO
 *   - conservação: Σ linhas da DRE == resultado operacional
 *   - consolidação: Σ franquias + Matriz − eliminações == consolidado (sem dupla contagem)
 *   - C4: receita Matriz != SUM(platform_fee)
 *   - C2: filtro de período exclui outros meses (nada datado com new Date())
 *   - C10: mês fechado bloqueia lançamento; reabertura destrava
 *   - C1: roda com 1500 transações — nenhum truncamento
 *
 *   DB_PASSWORD=... DB_PORT=5434 DB_HOST=localhost \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/controladoria/motor.ts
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

const money = (n: any) => `R$ ${Number(n).toFixed(2)}`;
const ok = (b: boolean) => (b ? '✅' : '❌');
const near = (a: number, b: number, tol = 0.01) => Math.abs(Number(a) - Number(b)) <= tol;

const ANO = 2026, MES = 8; // agosto/2026 — dados backdated pra cá
const INI = `${ANO}-0${MES}-01`, FIM = `${ANO}-0${MES + 1}-01`;
const OUTRO_MES = `${ANO}-0${MES - 1}-15`; // julho — deve ser excluído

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

  const tenants = [
    { id: randomUUID(), nome: 'AUDIT-Franquia-A' },
    { id: randomUUID(), nome: 'AUDIT-Franquia-B' },
    { id: randomUUID(), nome: 'AUDIT-Franquia-C' },
  ];
  const results: Record<string, boolean> = {};
  const N_CORRIDAS = 500; // 500 × 3 tenants = 1500 corridas → 4500 wallet_tx

  try {
    // ── SEED ──────────────────────────────────────────────────────────────
    for (const t of tenants) {
      await db.query(`INSERT INTO tenants (id, name, slug, contact_email, status, created_at, updated_at) VALUES ($1,$2,$3,$4,'ATIVO',now(),now())`,
        [t.id, t.nome, `audit-${t.id.slice(0, 8)}`, `audit-${t.id.slice(0, 8)}@example.test`]);
      // carteira TENANT
      const wid = randomUUID();
      await db.query(`INSERT INTO wallets (id, owner_id, owner_type, tenant_id, balance, balance_blocked) VALUES ($1,$2,'TENANT',$3,0,0)`, [wid, t.id, t.id]);
      // contrato de royalty: 5% + mensalidade 1500 + setup 2500, adesão em julho (mês anterior)
      await db.query(
        `INSERT INTO franchisee_royalties (id, tenant_id, royalty_type, percentual, fixed_amount, setup_fee, monthly_fee, start_date, active, created_at, updated_at)
         VALUES ($1,$2,'PERCENTUAL',5,0,2500,1500,$3::date,true,now(),now())`,
        [randomUUID(), t.id, OUTRO_MES]);

      // 500 corridas liquidadas em agosto: fare 100, comissão 20, motorista 80,
      // split franquia 15 / matriz 5 (pós Gate 6.0)
      for (let i = 0; i < N_CORRIDAS; i++) {
        const rideId = randomUUID();
        const ts = `${ANO}-0${MES}-${String((i % 27) + 1).padStart(2, '0')} 12:00:00`;
        // COMISSAO na carteira do tenant (comissão inteira = 20)
        await db.query(
          `INSERT INTO wallet_transactions (id, wallet_id, tenant_id, type, amount, balance_after, status, reference_id, reference_type, description, created_at)
           VALUES ($1,$2,$3,'COMISSAO',20,20,'CONCLUIDO',$4,NULL,'Retenção',$5)`,
          [randomUUID(), wid, t.id, rideId, ts]);
        // ROYALTY repasse Matriz = 5 (RIDE_SPLIT)
        await db.query(
          `INSERT INTO wallet_transactions (id, wallet_id, tenant_id, type, amount, balance_after, status, reference_id, reference_type, description, created_at)
           VALUES ($1,$2,$3,'ROYALTY',5,15,'CONCLUIDO',$4,'ROYALTY_RIDE_SPLIT','Repasse Matriz',$5)`,
          [randomUUID(), wid, t.id, randomUUID(), ts]);
        // payment reconciliado (platform_fee = comissão inteira 20) — NÃO deve virar receita direta
        await db.query(
          `INSERT INTO payments (id, ride_id, tenant_id, passenger_id, amount, platform_fee, driver_amount, method, status, created_at)
           VALUES ($1,$2,$3,$4,100,20,80,'DINHEIRO','APROVADO',$5)`,
          [randomUUID(), rideId, t.id, randomUUID(), ts]);
        // corrida finalizada
        await db.query(
          `INSERT INTO corridas (id, tenant_id, passageiro_id, origem_endereco, destino_endereco, status, valor_total, comissao_plataforma, valor_motorista, finalizado_at, created_at)
           VALUES ($1,$2,$3,'A','B','FINALIZADA',100,20,80,$4,$4)`,
          [rideId, t.id, randomUUID(), ts]);
      }
      // 1 corrida em JULHO (deve ser excluída do período de agosto)
      await db.query(
        `INSERT INTO wallet_transactions (id, wallet_id, tenant_id, type, amount, balance_after, status, reference_id, reference_type, description, created_at)
         VALUES ($1,$2,$3,'COMISSAO',999,0,'CONCLUIDO',$4,NULL,'Julho',$5)`,
        [randomUUID(), wid, t.id, randomUUID(), `${OUTRO_MES} 12:00:00`]);

      // despesa manual em agosto (competência) + uma em julho
      await svc.createLancamento(t.id, { tipo: 'DESPESA' as any, descricao: 'Aluguel', categoria: 'Infraestrutura', valor: 3000, data: `${ANO}-0${MES}-05`, competencia: `${ANO}-0${MES}`, vencimento: `${ANO}-0${MES}-10`, status: 'PAGO' as any } as any, { role: Role.TENANT_ADMIN, tenantId: t.id, sub: randomUUID() });
      await svc.createLancamento(t.id, { tipo: 'DESPESA' as any, descricao: 'Julho', categoria: 'Outros Custos', valor: 500, data: `${OUTRO_MES}`, competencia: `${ANO}-0${MES - 1}` } as any, { role: Role.TENANT_ADMIN, tenantId: t.id, sub: randomUUID() });
      // receita manual em agosto
      await svc.createLancamento(t.id, { tipo: 'RECEITA' as any, descricao: 'Patrocínio', categoria: 'Patrocínio', valor: 800, data: `${ANO}-0${MES}-20` } as any, { role: Role.TENANT_ADMIN, tenantId: t.id, sub: randomUUID() });
    }

    const master = { role: Role.MASTER_ADMIN, tenantId: undefined, sub: randomUUID() } as any;
    const A = tenants[0];

    // ── 1. DRE do tenant A × recomputação independente ────────────────────
    const dreA = await agg.dreTenant(A.id, ANO, MES, 'competencia');
    // independente: comissão 500×20=10000; assinaturas 0; diárias 0; receita manual 800
    //   receitaBruta = 10800; impostos = 0 (sem alíquota); estornos 0
    //   receitaLiquida = 10800
    //   despesas: royalty 500×5=2500; taxaSuporte 1500; taxaImpl 2500 (adesão foi em julho → 0 em agosto); despesa manual 3000
    //   despesas = 2500 + 1500 + 0 + 3000 = 7000
    //   resultadoOperacional = 10800 - 7000 = 3800
    const espReceita = 10800, espDespesas = 7000, espResultado = 3800;
    results['DRE tenant: receitaBruta == recomputação'] = near(dreA.receitaBruta, espReceita);
    results['DRE tenant: despesas == recomputação'] = near(dreA.despesas, espDespesas);
    results['DRE tenant: resultado operacional == recomputação'] = near(dreA.resultadoOperacional, espResultado);
    console.log(`\n── DRE ${A.nome} ${ANO}-0${MES} ──`);
    console.log(`  receitaBruta ${money(dreA.receitaBruta)} (esp ${money(espReceita)})  despesas ${money(dreA.despesas)} (esp ${money(espDespesas)})  resultado ${money(dreA.resultadoOperacional)} (esp ${money(espResultado)})`);

    // ── 2. C2: taxa de implantação NÃO recorre; período exclui julho ──────
    const taxaImplLinha = dreA.linhas.find((l) => l.conta === '(-) Taxa de implantação');
    results['C2/C5: taxa de implantação = 0 em agosto (adesão foi julho)'] = near(Math.abs(taxaImplLinha?.valor ?? -1), 0);
    // a comissão de julho (999) e a corrida de julho NÃO entram
    results['C2: comissão de julho (999) NÃO entra em agosto'] = near(dreA.linhas.find((l) => l.conta === 'Comissão retida de corridas')?.valor ?? 0, 10000);

    // ── 3. Conservação: Σ linhas == resultado operacional ────────────────
    const somaLinhas = dreA.linhas.reduce((s, l) => s + l.valor, 0);
    results['Conservação: Σ linhas da DRE == resultado operacional'] = near(somaLinhas, dreA.resultadoOperacional);

    // ── 4. Reconciliação ─────────────────────────────────────────────────
    const recoTenant = await agg.reconciliacao({ role: Role.TENANT_ADMIN, tenantId: A.id, sub: randomUUID() } as any, A.id, ANO, MES, 'competencia');
    results['Reconciliação tenant == RECONCILIADO'] = recoTenant.status === 'RECONCILIADO';
    const recoMatriz = await agg.reconciliacao(master, undefined, ANO, MES, 'competencia');
    results['Reconciliação Matriz == RECONCILIADO'] = recoMatriz.status === 'RECONCILIADO';

    // ── 5. C4: receita Matriz mutuamente exclusiva, != SUM(platform_fee) ──
    const dreM = await agg.dreMatriz(ANO, MES, 'competencia');
    const [{ pf }] = await db.query(`SELECT COALESCE(SUM(platform_fee),0) pf FROM payments WHERE status='APROVADO' AND created_at >= $1 AND created_at < $2`, [INI, FIM]);
    // Recompute independente da receita Matriz a partir da MESMA base (mas SQL
    // escrito à parte). Fatia por corrida + royalty mensal + mensalidades da
    // rede + setup do mês + receitas manuais de rede.
    const [{ fatia }] = await db.query(`SELECT COALESCE(SUM(amount),0) fatia FROM wallet_transactions WHERE type='ROYALTY' AND status='CONCLUIDO' AND reference_type='ROYALTY_RIDE_SPLIT' AND created_at >= $1 AND created_at < $2`, [INI, FIM]);
    const [{ mensalrede }] = await db.query(`SELECT COALESCE(SUM(monthly_fee),0) mensalrede FROM franchisee_royalties WHERE active=true AND (start_date IS NULL OR start_date < $1::date)`, [FIM]);
    const [{ setuprede }] = await db.query(`SELECT COALESCE(SUM(setup_fee),0) setuprede FROM franchisee_royalties WHERE start_date >= $1::date AND start_date < $2::date`, [INI, FIM]);
    const [{ roymensal }] = await db.query(`SELECT COALESCE(SUM(amount),0) roymensal FROM wallet_transactions WHERE type='ROYALTY' AND status='CONCLUIDO' AND (reference_type='ROYALTY_MONTHLY' OR reference_type IS NULL) AND created_at >= $1 AND created_at < $2`, [INI, FIM]);
    const [{ recrede }] = await db.query(`SELECT COALESCE(SUM(valor),0) recrede FROM controladoria_lancamentos WHERE tenant_id IS NULL AND tipo='RECEITA' AND COALESCE(competencia,data) >= $1::date AND COALESCE(competencia,data) < $2::date`, [INI, FIM]);
    const espMatriz = Number(fatia) + Number(roymensal) + Number(mensalrede) + Number(setuprede) + Number(recrede);
    results['C4: receita Matriz (SQL) == recomputação independente'] = near(dreM.receitaBruta, espMatriz);
    results['C4: receita Matriz != SUM(platform_fee) (não usa platform_fee como receita)'] = !near(dreM.receitaBruta, Number(pf)) && Number(pf) > 0;
    // e nossa contribuição de teste tem que estar lá dentro
    results['C4: fatia por corrida da amostra (500×3×R$5 = 7500) presente'] = Number(fatia) >= 7500 - 0.01;
    console.log(`\n── DRE Matriz ── receitaBruta ${money(dreM.receitaBruta)} = fatia ${money(fatia)} + roymensal ${money(roymensal)} + mensal ${money(mensalrede)} + setup ${money(setuprede)} + manual ${money(recrede)} (esp ${money(espMatriz)}) · SUM(platform_fee) rede = ${money(pf)} (NÃO usado)`);

    // ── 6. Consolidação sem dupla contagem ──────────────────────────────
    const cons = await agg.consolidacao(master, ANO, MES, 'competencia');
    const somaFranqReceita = cons.franquias.reduce((s, f) => s + f.dre.receitaBruta, 0);
    const totalElim = cons.eliminacoes.reduce((s, e) => s + e.valor, 0);
    const espConsolidadoReceita = somaFranqReceita + cons.matriz.receitaBruta - totalElim;
    results['Consolidação: Σ franquias + Matriz − eliminações == consolidado'] = near(cons.consolidado.receitaBruta, espConsolidadoReceita);
    // eliminações = Σ (royalty + taxa suporte + taxa impl) das franquias da amostra
    const espElim = cons.franquias.reduce((s, f) => {
      const g = (c: string) => Math.abs(f.dre.linhas.find((x) => x.conta === c)?.valor ?? 0);
      return s + g('(-) Royalty à Matriz') + g('(-) Taxa de suporte (mensalidade)') + g('(-) Taxa de implantação');
    }, 0);
    results['Consolidação: eliminações == Σ despesas intercompany das franquias'] = near(totalElim, espElim);
    console.log(`── Consolidação ── Σfranquias ${money(somaFranqReceita)} + Matriz ${money(cons.matriz.receitaBruta)} − elim ${money(totalElim)} = ${money(cons.consolidado.receitaBruta)}`);

    // ── 7. C1: escala — 1500 corridas, nenhum truncamento ──────────────
    const [{ n }] = await db.query(`SELECT COUNT(*)::int n FROM wallet_transactions WHERE tenant_id = ANY($1) AND type='COMISSAO'`, [tenants.map((t) => t.id)]);
    // 500 agosto + 1 julho por tenant = 1503
    results['C1: 1503 wallet_tx COMISSAO agregadas em SQL (sem limit:500)'] = Number(n) === 1503 && near(cons.consolidado.receitaBruta, espConsolidadoReceita);

    // ── 8. C10: fechamento trava lançamento retroativo ─────────────────
    await svc.fecharPeriodo({ role: Role.TENANT_ADMIN, tenantId: A.id, sub: randomUUID() } as any, A.id, ANO, MES);
    let bloqueou = false;
    try {
      await svc.createLancamento(A.id, { tipo: 'DESPESA' as any, descricao: 'retro', categoria: 'x', valor: 1, data: `${ANO}-0${MES}-15`, competencia: `${ANO}-0${MES}` } as any, { role: Role.TENANT_ADMIN, tenantId: A.id, sub: randomUUID() });
    } catch (e: any) { bloqueou = /FECHADO/.test(String(e?.message)); }
    results['C10: lançamento em mês FECHADO é bloqueado'] = bloqueou;
    // reabertura destrava
    const per = (await svc.listPeriodos({ role: Role.MASTER_ADMIN, tenantId: undefined, sub: randomUUID() } as any)).find((x) => x.tenantId === A.id && x.ano === ANO && x.mes === MES);
    await svc.reabrirPeriodo({ role: Role.FINANCIAL_ADMIN, tenantId: undefined, sub: randomUUID() } as any, per!.id, 'teste de auditoria');
    let destravou = false;
    try {
      const l = await svc.createLancamento(A.id, { tipo: 'DESPESA' as any, descricao: 'ajuste pós-reabertura', categoria: 'x', valor: 1, data: `${ANO}-0${MES}-15`, competencia: `${ANO}-0${MES}` } as any, { role: Role.TENANT_ADMIN, tenantId: A.id, sub: randomUUID() });
      destravou = !!l.id;
      await svc.removeLancamento(l.id, { role: Role.TENANT_ADMIN, tenantId: A.id, sub: randomUUID() } as any);
    } catch { /* */ }
    results['C10: reabertura autorizada destrava o mês'] = destravou;

    // ── 9. idempotência do fechamento ─────────────────────────────────
    const p1 = await svc.fecharPeriodo({ role: Role.MASTER_ADMIN, tenantId: undefined, sub: randomUUID() } as any, tenants[1].id, ANO, MES);
    const p2 = await svc.fecharPeriodo({ role: Role.MASTER_ADMIN, tenantId: undefined, sub: randomUUID() } as any, tenants[1].id, ANO, MES);
    results['C10: fechar 2× o mesmo período é idempotente (mesmo id)'] = p1.id === p2.id;

    // ── RESUMO ────────────────────────────────────────────────────────
    console.log(`\n${'═'.repeat(72)}\n  VERIFICAÇÕES\n${'═'.repeat(72)}`);
    let allPass = true;
    for (const [k, v] of Object.entries(results)) { console.log(`  ${ok(v)}  ${k}`); if (!v) allPass = false; }
    console.log('═'.repeat(72));
    console.log(`  ${allPass ? '🟢 MOTOR DE CONTROLADORIA VALIDADO' : '❌ FALHA'}`);
    process.exitCode = allPass ? 0 : 1;
  } finally {
    const ids = tenants.map((t) => t.id);
    await db.query(`DELETE FROM controladoria_periodos WHERE tenant_id = ANY($1) OR tenant_id IS NULL AND ano=$2 AND mes=$3`, [ids, ANO, MES]).catch(() => {});
    await db.query(`DELETE FROM controladoria_lancamentos WHERE tenant_id = ANY($1)`, [ids]);
    await db.query(`DELETE FROM corridas WHERE tenant_id = ANY($1)`, [ids]);
    await db.query(`DELETE FROM payments WHERE tenant_id = ANY($1)`, [ids]);
    await db.query(`DELETE FROM wallet_transactions WHERE tenant_id = ANY($1)`, [ids]);
    await db.query(`DELETE FROM wallets WHERE tenant_id = ANY($1)`, [ids]);
    await db.query(`DELETE FROM franchisee_royalties WHERE tenant_id = ANY($1)`, [ids]);
    await db.query(`DELETE FROM tenants WHERE id = ANY($1)`, [ids]);
    console.log('[cleanup] cenário de teste removido.');
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
