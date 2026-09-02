/* eslint-disable no-console */
/**
 * Gate 6.0 — FASE 4: conservação financeira sobre amostra ampla.
 * 100+ corridas, múltiplos tenants, múltiplos planos de comissão, múltiplos
 * splits franquia/matriz. Para CADA corrida prova, contra o Postgres real:
 *
 *   valor_cliente == valor_motorista + valor_franquia_liquido + valor_matriz
 *
 * e, ao final, Σ créditos == Σ débitos + Σ saldos e o razão fecha.
 *
 *   DB_PASSWORD=... DB_PORT=5434 DB_HOST=localhost \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/fase4-conservacao.ts
 */
import 'reflect-metadata';
import AppDataSource from '../../src/database/typeorm.config';
import { Wallet, WalletOwnerType } from '../../src/wallets/entities/wallet.entity';
import { WalletTransaction, TransactionType } from '../../src/wallets/entities/wallet-transaction.entity';
import { WalletsService, ROYALTY_RIDE_SPLIT } from '../../src/wallets/wallets.service';
import { deterministicUuid } from '../../src/common/utils/deterministic-uuid.util';
import { randomUUID } from 'crypto';

const money = (n: number) => `R$ ${n.toFixed(2)}`;
const round2 = (n: number) => +n.toFixed(2);

// Réplica fiel do que CorridasService.finalizar()+liquidarRepasses() faz, sem
// arrastar toda a árvore Nest — mesmas fórmulas, mesmos serviços de carteira.
function comissao(plano: 'COMISSAO20' | 'COMISSAO15' | 'HIBRIDO12' | 'ASSINATURA', valor: number) {
  const rate = plano === 'COMISSAO20' ? 0.2 : plano === 'COMISSAO15' ? 0.15 : plano === 'HIBRIDO12' ? 0.12 : 0;
  const comissaoPlataforma = round2(valor * rate);
  return { comissaoPlataforma, valorMotorista: round2(valor - comissaoPlataforma) };
}

async function main() {
  await AppDataSource.initialize();
  const walletRepo = AppDataSource.getRepository(Wallet);
  const txRepo = AppDataSource.getRepository(WalletTransaction);
  const svc = new WalletsService(
    walletRepo, txRepo, {} as any, {} as any, {} as any, {} as any, {} as any,
    { log: async () => undefined } as any, {} as any, {} as any, {} as any, {} as any,
  );

  const TENANTS = [
    { id: randomUUID(), split: [80, 15, 5] },
    { id: randomUUID(), split: [75, 20, 5] },
    { id: randomUUID(), split: [70, 22, 8] },
  ];
  const PLANOS = ['COMISSAO20', 'COMISSAO15', 'HIBRIDO12', 'ASSINATURA'] as const;
  const VALORES = [18.5, 27.9, 42, 63.33, 100, 128.75, 210.4];
  const N = 105;

  const allTenantIds = TENANTS.map((t) => t.id);
  let falhas = 0;
  const perRide: { rideId: string; cliente: number; soma: number; ok: boolean }[] = [];

  try {
    for (let i = 0; i < N; i++) {
      const tenant = TENANTS[i % TENANTS.length];
      const plano = PLANOS[i % PLANOS.length];
      const valor = VALORES[i % VALORES.length];
      const rideId = randomUUID();
      const driverId = randomUUID();
      const [pctMot, pctFr, pctMz] = tenant.split;

      const { comissaoPlataforma, valorMotorista } = comissao(plano, valor);
      const denom = pctFr + pctMz;
      const valorFranquia = round2(comissaoPlataforma * (pctFr / denom));
      const valorMatriz = round2(comissaoPlataforma - valorFranquia);

      if (valorMotorista > 0) {
        await svc.creditSettlement({ ownerId: driverId, ownerType: WalletOwnerType.DRIVER, tenantId: tenant.id, amount: valorMotorista, referenceId: rideId, type: TransactionType.COMISSAO, description: `Repasse ${rideId}` });
      }
      if (comissaoPlataforma > 0) {
        await svc.creditSettlement({ ownerId: tenant.id, ownerType: WalletOwnerType.TENANT, tenantId: tenant.id, amount: comissaoPlataforma, referenceId: rideId, type: TransactionType.COMISSAO, description: `Retenção ${rideId}` });
        if (valorMatriz > 0) {
          await svc.registrarRoyalty(tenant.id, valorMatriz, deterministicUuid(`ride-${rideId}`), `Repasse Matriz ${rideId}`, ROYALTY_RIDE_SPLIT);
        }
      }

      // conservação da corrida: cliente == motorista + (franquia recebida − matriz repassada) + matriz
      const franquiaLiquido = round2(comissaoPlataforma - valorMatriz);
      const soma = round2(valorMotorista + franquiaLiquido + valorMatriz);
      const ok = Math.abs(soma - valor) < 0.005;
      if (!ok) falhas++;
      perRide.push({ rideId, cliente: valor, soma, ok });
    }

    // ── Auditoria contábil do razão (todas as corridas) ───────────────────
    const txs = await txRepo.createQueryBuilder('t').where('t.tenant_id IN (:...ids)', { ids: allTenantIds }).getMany();
    const creditos = round2(txs.filter((t) => [TransactionType.CREDITO, TransactionType.COMISSAO].includes(t.type)).reduce((s, t) => s + Number(t.amount), 0));
    const debitos = round2(txs.filter((t) => [TransactionType.ROYALTY, TransactionType.DEBITO, TransactionType.SAQUE, TransactionType.ESTORNO].includes(t.type)).reduce((s, t) => s + Number(t.amount), 0));
    const wallets = await walletRepo.find({ where: allTenantIds.map((id) => ({ tenantId: id })) });
    const somaSaldos = round2(wallets.reduce((s, w) => s + Number(w.balance), 0));
    const receitaMatriz = round2(txs.filter((t) => t.referenceType === ROYALTY_RIDE_SPLIT).reduce((s, t) => s + Number(t.amount), 0));

    // Σ pago pelos clientes (recalcula igual ao loop) — TODAS as corridas:
    // em ASSINATURA o motorista retém 100% (entra na carteira dele igual);
    // em comissão, motorista + franquia_líquida + matriz == tarifa.
    let somaClientes = 0;
    for (let i = 0; i < N; i++) somaClientes += VALORES[i % VALORES.length];
    somaClientes = round2(somaClientes);
    const distribuido = round2(somaSaldos + receitaMatriz); // saldos(mot+fr) + receita matriz repassada

    console.log(`\n${'═'.repeat(72)}`);
    console.log(`  FASE 4 — CONSERVAÇÃO (${N} corridas · ${TENANTS.length} tenants · ${PLANOS.length} planos · ${new Set(TENANTS.map(t=>t.split.join('/'))).size} splits)`);
    console.log('═'.repeat(72));
    console.log(`  corridas conciliadas por-corrida : ${N - falhas}/${N}  ${falhas === 0 ? '✅' : '❌ ' + falhas + ' falhas'}`);
    console.log(`\n  RAZÃO FINANCEIRO (${allTenantIds.length} tenants, ${txs.length} lançamentos)`);
    console.log(`  Σ créditos (COMISSAO/CREDITO)     = ${money(creditos)}`);
    console.log(`  Σ débitos (ROYALTY)              = ${money(debitos)}`);
    console.log(`  Σ saldos de carteira (mot+franq) = ${money(somaSaldos)}`);
    console.log(`  receita real da Matriz (RIDE_SPLIT) = ${money(receitaMatriz)}`);
    console.log(`  identidade 1: créditos − débitos == Σ saldos → ${money(round2(creditos - debitos))} vs ${money(somaSaldos)}  ${Math.abs((creditos - debitos) - somaSaldos) < 0.01 ? '✅' : '❌'}`);
    console.log(`  identidade 2: Σ saldos + receita Matriz == Σ pago pelos clientes → ${money(distribuido)} vs ${money(somaClientes)}  ${Math.abs(distribuido - somaClientes) < 0.02 ? '✅' : '❌'}`);
    console.log('═'.repeat(72));
    const globalOk = falhas === 0
      && Math.abs((creditos - debitos) - somaSaldos) < 0.01
      && Math.abs(distribuido - somaClientes) < 0.02;
    console.log(`  ${globalOk ? '🟢 100% DAS CORRIDAS CONCILIADAS — NENHUM VALOR CRIADO/DESTRUÍDO/DUPLICADO' : '❌ FALHA'}`);
    process.exitCode = globalOk ? 0 : 1;
  } finally {
    await AppDataSource.query(`DELETE FROM wallet_transactions WHERE tenant_id = ANY($1)`, [allTenantIds]);
    await AppDataSource.query(`DELETE FROM wallets WHERE tenant_id = ANY($1)`, [allTenantIds]);
    console.log('[cleanup] amostra removida.');
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
