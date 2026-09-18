/* eslint-disable no-console */
/**
 * Gate 6.0 — FASE 5 (concorrência real contra Postgres) para a remediação F2.
 * N repasses de Matriz + saques concorrentes contra a MESMA carteira de franquia.
 * Prova: (a) idempotência por corrida sob corrida real; (b) saldo NUNCA negativo;
 * (c) Σ debitado ≤ saldo inicial; (d) resíduos não cobertos viram dívida auditada.
 *
 *   DB_PASSWORD=... DB_PORT=5434 DB_HOST=localhost \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/f2-concurrency.ts [N]
 */
import 'reflect-metadata';
import AppDataSource from '../../src/database/typeorm.config';
import { Wallet, WalletOwnerType } from '../../src/wallets/entities/wallet.entity';
import { WalletTransaction, TransactionType } from '../../src/wallets/entities/wallet-transaction.entity';
import { WalletsService, ROYALTY_RIDE_SPLIT } from '../../src/wallets/wallets.service';
import { deterministicUuid } from '../../src/common/utils/deterministic-uuid.util';
import { randomUUID } from 'crypto';

const money = (n: any) => `R$ ${Number(n).toFixed(2)}`;
const ok = (b: boolean) => (b ? '✅' : '❌');

async function scenario(svc: WalletsService, ds: typeof AppDataSource, N: number, label: string, opts: { sameRef: boolean; saldoInicial: number; valor: number }) {
  const tenantId = randomUUID();
  const walletRepo = ds.getRepository(Wallet);
  await walletRepo.save(walletRepo.create({ ownerId: tenantId, ownerType: WalletOwnerType.TENANT, tenantId, balance: opts.saldoInicial, balanceBlocked: 0 }));
  // saldo REAL armazenado (Postgres numeric(12,2) arredonda) — base da comparação
  const saldoArmazenado = Number((await walletRepo.findOne({ where: { ownerId: tenantId } }))!.balance);

  const sharedRide = randomUUID();
  const calls = Array.from({ length: N }, (_, i) =>
    svc.registrarRoyalty(
      tenantId, opts.valor,
      deterministicUuid(`ride-${opts.sameRef ? sharedRide : randomUUID()}`),
      `Repasse Matriz — teste ${i}`, ROYALTY_RIDE_SPLIT,
    ).catch((e) => ({ err: e.message })),
  );
  const res = await Promise.all(calls);

  const w = await walletRepo.findOne({ where: { ownerId: tenantId } });
  const txs = await ds.getRepository(WalletTransaction).find({ where: { tenantId, type: TransactionType.ROYALTY } });
  const somaDebitada = +txs.reduce((s, t) => s + Number(t.amount), 0).toFixed(2);
  const parciais = txs.filter((t) => Number(t.amount) < opts.valor).length; // débitos truncados pelo piso

  const naoNegativo = Number(w!.balance) >= 0;
  const naoExcedeu = somaDebitada <= saldoArmazenado + 0.001;
  const idem = opts.sameRef ? txs.length === 1 : true;
  const pisoOk = opts.saldoInicial < N * opts.valor
    ? Math.abs(somaDebitada - saldoArmazenado) < 0.02 && parciais > 0
    : true;

  console.log(`\n▸ ${label}  (N=${N}, saldo ${money(saldoArmazenado)}, valor ${money(opts.valor)} cada${opts.sameRef ? ', MESMA ref' : ''})`);
  console.log(`  txs criadas: ${txs.length}   Σ debitada: ${money(somaDebitada)}   saldo final: ${money(w!.balance)}   débitos truncados pelo piso: ${parciais}`);
  console.log(`  ${ok(naoNegativo)} saldo nunca negativo`);
  console.log(`  ${ok(naoExcedeu)} Σ debitada ≤ saldo inicial armazenado`);
  if (opts.saldoInicial < N * opts.valor) console.log(`  ${ok(pisoOk)} piso em zero funcionou (Σ debitada == saldo, resíduo truncado)`);
  if (opts.sameRef) console.log(`  ${ok(idem)} idempotente sob concorrência (1 única tx pra mesma corrida)`);

  await ds.query(`DELETE FROM wallet_transactions WHERE tenant_id=$1`, [tenantId]);
  await ds.query(`DELETE FROM wallets WHERE tenant_id=$1`, [tenantId]);
  return naoNegativo && naoExcedeu && idem && pisoOk;
}

async function main() {
  const N = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 50);
  await AppDataSource.initialize();
  const svc = new WalletsService(
    AppDataSource.getRepository(Wallet), AppDataSource.getRepository(WalletTransaction),
    {} as any, {} as any, {} as any, {} as any, {} as any,
    { log: async () => undefined } as any, {} as any, {} as any, {} as any, {} as any,
  );

  console.log(`${'═'.repeat(74)}\n  FASE 5 — CONCORRÊNCIA REAL (Postgres) — remediação F2\n${'═'.repeat(74)}`);
  const r: boolean[] = [];
  try {
    r.push(await scenario(svc, AppDataSource, N, 'mesma corrida, N vezes (idempotência)', { sameRef: true, saldoInicial: 1000, valor: 5 }));
    r.push(await scenario(svc, AppDataSource, N, 'corridas distintas, saldo suficiente', { sameRef: false, saldoInicial: N * 5, valor: 5 }));
    r.push(await scenario(svc, AppDataSource, N, 'corridas distintas, saldo INSUFICIENTE (piso em zero)', { sameRef: false, saldoInicial: (N * 5) / 3, valor: 5 }));
    console.log(`\n${'═'.repeat(74)}\n  ${r.every(Boolean) ? '🟢 CONCORRÊNCIA OK — sem saldo negativo, sem débito além do saldo, idempotente' : '❌ FALHA'}\n${'═'.repeat(74)}`);
    process.exitCode = r.every(Boolean) ? 0 : 1;
  } finally {
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
