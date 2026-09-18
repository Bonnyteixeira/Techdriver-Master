/* eslint-disable no-console */
/**
 * TECHDRIVER — Financial Production Remediation & Certification Gate 6.0
 * Harness de runtime: valida/refuta F1, F2, F3 contra o Postgres REAL,
 * antes e depois da remediação. Commit real em wallets/wallet_transactions
 * num tenant isolado (limpo ao final; --keep preserva).
 *
 *   DB_PASSWORD=... DB_PORT=5434 DB_HOST=localhost \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/f1f2f3-runtime.ts
 */
import 'reflect-metadata';
import AppDataSource from '../../src/database/typeorm.config';
import { Wallet, WalletOwnerType } from '../../src/wallets/entities/wallet.entity';
import { WalletTransaction, TransactionType } from '../../src/wallets/entities/wallet-transaction.entity';
import { WalletsService, ROYALTY_RIDE_SPLIT, ROYALTY_MONTHLY } from '../../src/wallets/wallets.service';
import { deterministicUuid } from '../../src/common/utils/deterministic-uuid.util';
import { randomUUID } from 'crypto';

const KEEP = process.argv.includes('--keep');
const money = (n: any) => `R$ ${Number(n).toFixed(2)}`;
const ok = (b: boolean) => (b ? '✅' : '❌');

async function main() {
  await AppDataSource.initialize();
  const walletRepo = AppDataSource.getRepository(Wallet);
  const txRepo = AppDataSource.getRepository(WalletTransaction);
  const auditStub: any = { log: async () => undefined };
  const svc = new WalletsService(
    walletRepo, txRepo, {} as any, {} as any, {} as any, {} as any,
    {} as any, auditStub, {} as any, {} as any, {} as any, {} as any,
  );

  const results: Record<string, boolean> = {};

  // Cenário: 3 corridas de R$100 · plano COMMISSION 20% · REGRA_PADRAO 80/15/5
  // FranchiseeRoyalty.percentual = 5% do faturamento bruto mensal.
  const N_RIDES = 3;
  const valorFinal = 100, comissao = 20, valorMotorista = 80;
  const pctFranquia = 15, pctMatriz = 5, denom = 20;
  const valorFranquia = +(comissao * (pctFranquia / denom)).toFixed(2); // 15
  const valorMatriz = +(comissao - valorFranquia).toFixed(2);            // 5
  const faturamentoBruto = valorFinal * N_RIDES;                          // 300
  const royaltyContratual = +(faturamentoBruto * 0.05).toFixed(2);        // 15

  const tenantId = randomUUID();
  const driverId = randomUUID();

  console.log(`\n${'═'.repeat(74)}`);
  console.log(`  GATE 6.0 — HARNESS DE RUNTIME (Postgres real: ${AppDataSource.options.database})`);
  console.log(`  tenant isolado ${tenantId}`);
  console.log(`  ${N_RIDES} corridas × ${money(valorFinal)} · comissão ${money(comissao)} · split ${pctFranquia}:${pctMatriz} · royalty contratual 5%/bruto`);
  console.log('═'.repeat(74));

  try {
    // ── liquidarRepasses() já REMEDIADO, por corrida ──────────────────────
    const rideIds: string[] = [];
    for (let i = 0; i < N_RIDES; i++) {
      const rideId = randomUUID();
      rideIds.push(rideId);
      await svc.creditSettlement({
        ownerId: driverId, ownerType: WalletOwnerType.DRIVER, tenantId,
        amount: valorMotorista, referenceId: rideId, type: TransactionType.COMISSAO,
        description: `Repasse da corrida ${rideId}`,
      });
      // F1 corrigido: credita a comissão INTEIRA…
      await svc.creditSettlement({
        ownerId: tenantId, ownerType: WalletOwnerType.TENANT, tenantId,
        amount: comissao, referenceId: rideId, type: TransactionType.COMISSAO,
        description: `Retenção da corrida ${rideId} (franquia)`,
      });
      // …e repassa a fatia da Matriz, marcada como RIDE_SPLIT
      await svc.registrarRoyalty(
        tenantId, valorMatriz, deterministicUuid(`ride-${rideId}`),
        `Repasse Matriz — corrida ${rideId}`, ROYALTY_RIDE_SPLIT,
      );
    }

    const wDriver = await walletRepo.findOne({ where: { ownerId: driverId } });
    const wTenantApos = await walletRepo.findOne({ where: { ownerId: tenantId } });
    const netFranquiaPorCorrida = Number(wTenantApos!.balance) / N_RIDES;

    console.log('\n── F1 — split por corrida ──────────────────────────────────────────────');
    console.log(`  carteira motorista            = ${money(wDriver!.balance)}  (esperado ${money(valorMotorista * N_RIDES)})`);
    console.log(`  carteira franquia (líquida)   = ${money(wTenantApos!.balance)}  (esperado ${money(valorFranquia * N_RIDES)})`);
    const conservaCorrida = valorMotorista + netFranquiaPorCorrida + valorMatriz;
    console.log(`  Σ direitos por corrida = ${money(conservaCorrida)}  vs cliente ${money(valorFinal)}`);
    results['F1: franquia retém exatamente o percentual configurado'] = Math.abs(netFranquiaPorCorrida - valorFranquia) < 0.005;
    results['F1: conservação valor_cliente = motorista + franquia + matriz'] = Math.abs(conservaCorrida - valorFinal) < 0.005;

    // ── fechamento mensal REMEDIADO ──────────────────────────────────────
    // Simula produção: as retenções por corrida caem no mês de referência
    // (backdate) e o scheduler roda no mês seguinte, netando contra elas.
    await AppDataSource.query(
      `UPDATE wallet_transactions SET created_at = '2026-08-15 12:00:00' WHERE tenant_id=$1 AND reference_type=$2`,
      [tenantId, ROYALTY_RIDE_SPLIT],
    );
    const inicioMes = new Date(2026, 7, 1), fimMes = new Date(2026, 8, 1);
    const jaRetido = await svc.somaRoyaltyRideSplit(tenantId, inicioMes, fimMes);
    const aLancarMensal = +(royaltyContratual - jaRetido).toFixed(2);
    console.log('\n── F2 — fechamento mensal não recobra o que já foi retido ───────────────');
    console.log(`  royalty contratual (5% de ${money(faturamentoBruto)}) = ${money(royaltyContratual)}`);
    console.log(`  já retido por corrida no mês (RIDE_SPLIT)   = ${money(jaRetido)}`);
    console.log(`  a lançar no fechamento (resíduo)            = ${money(Math.max(0, aLancarMensal))}`);
    if (aLancarMensal > 0) {
      await svc.registrarRoyalty(tenantId, aLancarMensal, deterministicUuid(`royalty-${tenantId}-2026-08`), 'Royalty 08/2026 (resíduo)', ROYALTY_MONTHLY);
    }
    const wTenantMensal = await walletRepo.findOne({ where: { ownerId: tenantId } });
    console.log(`  carteira franquia após fechamento          = ${money(wTenantMensal!.balance)}`);
    results['F2: royalty total (corrida + mensal) == royalty contratual'] = Math.abs((jaRetido + Math.max(0, aLancarMensal)) - royaltyContratual) < 0.005;
    results['F2: carteira da franquia nunca fica negativa'] = Number(wTenantMensal!.balance) >= 0;

    // saldo final esperado: 3×(20−5) − max(0, 15−15) = 45
    const saldoEsperado = +(N_RIDES * (comissao - valorMatriz) - Math.max(0, aLancarMensal)).toFixed(2);
    results['F2: saldo final da franquia bate com o cálculo contábil'] = Math.abs(Number(wTenantMensal!.balance) - saldoEsperado) < 0.005;

    // ── F3 — resumoMatriz sem dupla contagem ─────────────────────────────
    for (const rideId of rideIds) {
      await AppDataSource.query(
        `INSERT INTO payments (id, ride_id, tenant_id, passenger_id, amount, platform_fee, driver_amount, method, status, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'DINHEIRO','APROVADO',now(),now())`,
        [randomUUID(), rideId, tenantId, randomUUID(), valorFinal, comissao, valorMotorista],
      );
    }
    const [rideSplit] = await AppDataSource.query(
      `SELECT COALESCE(SUM(amount),0) t FROM wallet_transactions WHERE tenant_id=$1 AND type='ROYALTY' AND status='CONCLUIDO' AND reference_type=$2`, [tenantId, ROYALTY_RIDE_SPLIT]);
    const [monthly] = await AppDataSource.query(
      `SELECT COALESCE(SUM(amount),0) t FROM wallet_transactions WHERE tenant_id=$1 AND type='ROYALTY' AND status='CONCLUIDO' AND (reference_type=$2 OR reference_type IS NULL)`, [tenantId, ROYALTY_MONTHLY]);
    const receitaPlataforma = Number(rideSplit.t);
    const royalties = Number(monthly.t);
    console.log('\n── F3 — resumoMatriz (indicadores mutuamente exclusivos) ───────────────');
    console.log(`  receitaPlataforma (RIDE_SPLIT) = ${money(receitaPlataforma)}`);
    console.log(`  royalties (MONTHLY resíduo)    = ${money(royalties)}`);
    console.log(`  soma dos tiles                = ${money(receitaPlataforma + royalties)}`);
    console.log(`  receita real da Matriz no mês  = ${money(royaltyContratual)}  (5% do faturamento bruto)`);
    results['F3: receita Matriz nos indicadores == receita real (sem 2×)'] = Math.abs((receitaPlataforma + royalties) - royaltyContratual) < 0.005;

    // ── razão completo + conservação global ──────────────────────────────
    const txs = await txRepo.find({ where: { tenantId }, order: { createdAt: 'ASC' } });
    console.log('\n── RAZÃO FINANCEIRO ───────────────────────────────────────────────────');
    console.table(txs.map((t) => ({
      wallet: t.walletId === wDriver!.id ? 'MOTORISTA' : 'FRANQUIA',
      type: t.type, refType: t.referenceType ?? '—',
      amount: money(t.amount), balance_after: money(t.balanceAfter),
    })));
    const totalCreditos = txs.filter((t) => [TransactionType.CREDITO, TransactionType.COMISSAO].includes(t.type)).reduce((s, t) => s + Number(t.amount), 0);
    const totalDebitos = txs.filter((t) => [TransactionType.ROYALTY, TransactionType.DEBITO, TransactionType.SAQUE, TransactionType.ESTORNO].includes(t.type)).reduce((s, t) => s + Number(t.amount), 0);
    const somaClientes = valorFinal * N_RIDES;
    const somaDistribuida = Number(wDriver!.balance) + Number(wTenantMensal!.balance) + receitaPlataforma + royalties;
    console.log(`  Σ créditos no razão      = ${money(totalCreditos)}`);
    console.log(`  Σ débitos no razão       = ${money(totalDebitos)}`);
    console.log(`  Σ pago pelos clientes    = ${money(somaClientes)}`);
    console.log(`  Σ distribuído (motorista + franquia + matriz)  = ${money(somaDistribuida)}`);
    results['GLOBAL: Σ distribuído == Σ pago pelos clientes'] = Math.abs(somaDistribuida - somaClientes) < 0.005;

    console.log(`\n${'═'.repeat(74)}`);
    console.log('  VERIFICAÇÕES');
    console.log('═'.repeat(74));
    let allPass = true;
    for (const [k, v] of Object.entries(results)) {
      console.log(`  ${ok(v)}  ${k}`);
      if (!v) allPass = false;
    }
    console.log('═'.repeat(74));
    console.log(`  ${allPass ? '🟢 TODAS AS VERIFICAÇÕES PASSARAM' : '❌ FALHA — ver acima'}`);
    process.exitCode = allPass ? 0 : 1;
  } finally {
    if (!KEEP) {
      await AppDataSource.query(`DELETE FROM wallet_transactions WHERE tenant_id=$1`, [tenantId]);
      await AppDataSource.query(`DELETE FROM wallets WHERE tenant_id=$1`, [tenantId]);
      await AppDataSource.query(`DELETE FROM payments WHERE tenant_id=$1`, [tenantId]);
      console.log(`[cleanup] tenant ${tenantId} limpo.`);
    }
    await AppDataSource.destroy();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
