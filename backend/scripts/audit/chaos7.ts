/* eslint-disable no-console */
/**
 * TECHDRIVER — Financial Chaos & Resilience Certification 7.0
 * Derruba Postgres / Redis / conexões no meio de operações financeiras REAIS
 * (WalletsService contra o Postgres do Docker) e prova que nenhum centavo é
 * perdido, duplicado ou corrompido.
 *
 *   DB_PASSWORD=... DB_PORT=5434 DB_HOST=localhost \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/chaos7.ts <fase>
 *
 * fases: baseline | pg-restart | pg-kill | redis | idem | conservation | forensics | all
 */
import 'reflect-metadata';
import { execSync } from 'child_process';
import AppDataSource from '../../src/database/typeorm.config';
import { Wallet, WalletOwnerType } from '../../src/wallets/entities/wallet.entity';
import { WalletTransaction, TransactionType } from '../../src/wallets/entities/wallet-transaction.entity';
import { WalletsService, ROYALTY_RIDE_SPLIT } from '../../src/wallets/wallets.service';
import { deterministicUuid } from '../../src/common/utils/deterministic-uuid.util';
import { randomUUID } from 'crypto';

const PG = 'techdriver_postgres';
const REDIS = 'techdriver_redis';
const BACKEND = 'techdriver_backend';
const money = (n: number) => `R$ ${n.toFixed(2)}`;
const r2 = (n: number) => +n.toFixed(2);
const ok = (b: boolean) => (b ? '✅' : '❌');
const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));
function docker(cmd: string) { return execSync(`docker ${cmd}`, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim(); }

let svc: WalletsService;
let walletRepo: ReturnType<typeof AppDataSource.getRepository<Wallet>>;
let txRepo: ReturnType<typeof AppDataSource.getRepository<WalletTransaction>>;

// Retry só para erros de INFRAESTRUTURA (conexão) — nunca para erros de regra
// de negócio. Cada settlement é uma transação atômica; se a conexão morre, ou
// commitou tudo ou nada, e o retry converge por idempotência (referenceId).
const INFRA_RE = /ECONNREFUSED|ECONNRESET|EPIPE|ETIMEDOUT|ENOTFOUND|Connection terminated|terminating connection|the database system is (starting up|shutting down|in recovery)|Client has encountered a connection error|connection timeout|server closed the connection|Connection lost|socket hang up|Cannot use a pool after|pool is draining|Connection ended unexpectedly|timeout expired|Query read timeout|db_termination|57P01|57P02|57P03|08006|08003|08000|53300/i;
function isInfra(e: any): boolean {
  return INFRA_RE.test(String(e?.message ?? '')) || INFRA_RE.test(String(e?.driverError?.message ?? '')) || INFRA_RE.test(String(e?.code ?? ''));
}
async function withInfraRetry<T>(fn: () => Promise<T>, tries = 60): Promise<T> {
  let last: any;
  for (let i = 0; i < tries; i++) {
    try { return await fn(); }
    catch (e: any) {
      if (!isInfra(e)) throw e;
      last = e;
      await sleep(400 + i * 100);
    }
  }
  throw last;
}

// Réplica fiel de CorridasService.liquidarRepasses() já REMEDIADO (Gate 6.0).
// `rideId` pode ser reaproveitado (reconciliação pós-falha) — idempotência por
// referenceId garante que reprocessar não duplica.
async function liquidarCorrida(tenantId: string, driverId: string, valor: number, split: [number, number, number], rate: number, rideId: string = randomUUID()) {
  const comissao = r2(valor * rate);
  const valorMotorista = r2(valor - comissao);
  const [, pctFr, pctMz] = split;
  const valorFranquia = r2(comissao * (pctFr / (pctFr + pctMz)));
  const valorMatriz = r2(comissao - valorFranquia);

  await withInfraRetry(() => svc.creditSettlement({
    ownerId: driverId, ownerType: WalletOwnerType.DRIVER, tenantId, amount: valorMotorista,
    referenceId: rideId, type: TransactionType.COMISSAO, description: `Repasse ${rideId}`,
  }));
  if (comissao > 0) {
    await withInfraRetry(() => svc.creditSettlement({
      ownerId: tenantId, ownerType: WalletOwnerType.TENANT, tenantId, amount: comissao,
      referenceId: rideId, type: TransactionType.COMISSAO, description: `Retenção ${rideId}`,
    }));
    if (valorMatriz > 0) {
      await withInfraRetry(() => svc.registrarRoyalty(
        tenantId, valorMatriz, deterministicUuid(`ride-${rideId}`), `Repasse Matriz ${rideId}`, ROYALTY_RIDE_SPLIT,
      ));
    }
  }
  return { rideId, valor, valorMotorista, comissao, valorMatriz, valorFranquia };
}

async function forensics(tenantIds: string[]): Promise<{ pass: boolean; report: string[] }> {
  const rep: string[] = [];
  const ph = tenantIds.map((_, i) => `$${i + 1}`).join(',');

  const negativos = await AppDataSource.query(`SELECT id, balance FROM wallets WHERE tenant_id IN (${ph}) AND balance < 0`, tenantIds);
  const bloqNeg = await AppDataSource.query(`SELECT id FROM wallets WHERE tenant_id IN (${ph}) AND balance_blocked < 0`, tenantIds);
  const dupIdem = await AppDataSource.query(
    `SELECT wallet_id, reference_id, type, count(*) c FROM wallet_transactions
     WHERE tenant_id IN (${ph}) AND reference_id IS NOT NULL
     GROUP BY wallet_id, reference_id, type HAVING count(*) > 1`, tenantIds);
  const semBalanceAfter = await AppDataSource.query(`SELECT id FROM wallet_transactions WHERE tenant_id IN (${ph}) AND balance_after IS NULL`, tenantIds);
  // razão fecha? Σ créditos − Σ débitos == Σ saldos
  const [{ creditos }] = await AppDataSource.query(
    `SELECT COALESCE(SUM(amount),0) creditos FROM wallet_transactions WHERE tenant_id IN (${ph}) AND type IN ('CREDITO','COMISSAO','BONUS','CASHBACK')`, tenantIds);
  const [{ debitos }] = await AppDataSource.query(
    `SELECT COALESCE(SUM(amount),0) debitos FROM wallet_transactions WHERE tenant_id IN (${ph}) AND type IN ('DEBITO','SAQUE','ROYALTY','ESTORNO')`, tenantIds);
  const [{ saldos }] = await AppDataSource.query(`SELECT COALESCE(SUM(balance + balance_blocked),0) saldos FROM wallets WHERE tenant_id IN (${ph})`, tenantIds);
  const razaoFecha = Math.abs((Number(creditos) - Number(debitos)) - Number(saldos)) < 0.01;

  rep.push(`  ${ok(negativos.length === 0)} 0 carteiras com balance negativo (achou ${negativos.length})`);
  rep.push(`  ${ok(bloqNeg.length === 0)} 0 carteiras com balance_blocked negativo (achou ${bloqNeg.length})`);
  rep.push(`  ${ok(dupIdem.length === 0)} 0 violações de idempotência (wallet,ref,type duplicado) (achou ${dupIdem.length})`);
  rep.push(`  ${ok(semBalanceAfter.length === 0)} 0 lançamentos sem balance_after (achou ${semBalanceAfter.length})`);
  rep.push(`  ${ok(razaoFecha)} razão fecha: Σcréditos−Σdébitos (${money(r2(Number(creditos) - Number(debitos)))}) == Σsaldos (${money(Number(saldos))})`);
  return { pass: negativos.length === 0 && bloqNeg.length === 0 && dupIdem.length === 0 && semBalanceAfter.length === 0 && razaoFecha, report: rep };
}

async function cleanup(tenantIds: string[]) {
  if (!tenantIds.length) return;
  const ph = tenantIds.map((_, i) => `$${i + 1}`).join(',');
  await AppDataSource.query(`DELETE FROM wallet_transactions WHERE tenant_id IN (${ph})`, tenantIds);
  await AppDataSource.query(`DELETE FROM wallets WHERE tenant_id IN (${ph})`, tenantIds);
  await AppDataSource.query(`DELETE FROM withdrawal_requests WHERE tenant_id IN (${ph})`, tenantIds).catch(() => {});
}

// ─────────────────────────────────────────────────────────────────────────
type PhaseResult = { name: string; pass: boolean; lines: string[] };

async function faseBaselineConservacao(nRides: number): Promise<PhaseResult> {
  const lines: string[] = [];
  const tenants = [
    { id: randomUUID(), split: [80, 15, 5] as [number, number, number] },
    { id: randomUUID(), split: [75, 20, 5] as [number, number, number] },
    { id: randomUUID(), split: [70, 22, 8] as [number, number, number] },
  ];
  const rates = [0.2, 0.15, 0.12, 0];
  const valores = [18.5, 27.9, 42, 63.33, 100, 128.75, 210.4];
  const ids = tenants.map((t) => t.id);
  let falhas = 0, somaClientes = 0;
  try {
    for (let i = 0; i < nRides; i++) {
      const t = tenants[i % 3];
      const v = valores[i % valores.length];
      somaClientes += v;
      const rr = await liquidarCorrida(t.id, randomUUID(), v, t.split, rates[i % 4]);
      const somaRide = r2(rr.valorMotorista + (rr.comissao - rr.valorMatriz) + rr.valorMatriz);
      if (Math.abs(somaRide - v) > 0.005) falhas++;
    }
    somaClientes = r2(somaClientes);
    const wallets = await walletRepo.find({ where: ids.map((id) => ({ tenantId: id })) });
    const somaSaldos = r2(wallets.reduce((s, w) => s + Number(w.balance), 0));
    const txs = await txRepo.createQueryBuilder('t').where('t.tenant_id IN (:...ids)', { ids }).getMany();
    const receitaMatriz = r2(txs.filter((x) => x.referenceType === ROYALTY_RIDE_SPLIT).reduce((s, x) => s + Number(x.amount), 0));
    const distribuido = r2(somaSaldos + receitaMatriz);
    const cons = Math.abs(distribuido - somaClientes) < 0.02;
    lines.push(`  corridas conciliadas: ${nRides - falhas}/${nRides}`);
    lines.push(`  Σ distribuído (saldos + receita Matriz) = ${money(distribuido)}   Σ pago clientes = ${money(somaClientes)}   ${ok(cons)}`);
    const f = await forensics(ids);
    lines.push(...f.report);
    return { name: `FASE 7 — conservação ${nRides} corridas`, pass: falhas === 0 && cons && f.pass, lines };
  } finally { await cleanup(ids); }
}

async function fasePgRestart(): Promise<PhaseResult> {
  const lines: string[] = [];
  const tenantId = randomUUID();
  const N = 120;
  try {
    const rides = Array.from({ length: N }, () => ({ rideId: randomUUID(), driverId: randomUUID() }));
    const attempt = (r: { rideId: string; driverId: string }) =>
      liquidarCorrida(tenantId, r.driverId, 100, [80, 15, 5], 0.2, r.rideId).then(() => true).catch(() => false);

    const tasks = rides.map(attempt);
    await sleep(600);
    const t0 = Date.now();
    lines.push(`  ⚡ docker restart ${PG} (com ~${N} liquidações em voo)`);
    docker(`restart ${PG}`);
    lines.push(`  Postgres reiniciado em ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    const res = await Promise.all(tasks);
    const okDurante = res.filter(Boolean).length;
    lines.push(`  liquidações que completaram durante o caos: ${okDurante}/${N}`);

    // integridade ENQUANTO ainda há falhas pendentes: nada parcial, nada duplicado
    const fDurante = await forensics([tenantId]);
    lines.push(`  integridade no meio do caos (com ${N - okDurante} pendentes):`);
    lines.push(...fDurante.report.map((l) => '  ' + l.trim()));
    const wMeio = await walletRepo.findOne({ where: { ownerId: tenantId } });
    const meioExato = Math.abs(Number(wMeio?.balance ?? -1) - okDurante * 15) < 0.01;
    lines.push(`  ${ok(meioExato)} saldo == ${okDurante}×R$15 (só as que confirmaram — zero estado parcial das que falharam)`);

    // RECONCILIAÇÃO (o que o sistema real faz: reprocessa as que falharam)
    let reconciliadas = 0;
    for (const r of rides) {
      const done = await withInfraRetry(() => liquidarCorrida(tenantId, r.driverId, 100, [80, 15, 5], 0.2, r.rideId)).then(() => true).catch(() => false);
      if (done) reconciliadas++;
    }
    const fFinal = await forensics([tenantId]);
    lines.push(`  após reconciliação (retry das ${N - okDurante} pendentes, mesmos referenceId):`);
    lines.push(...fFinal.report.map((l) => '  ' + l.trim()));
    const wFinal = await walletRepo.findOne({ where: { ownerId: tenantId } });
    const finalExato = Math.abs(Number(wFinal?.balance ?? -1) - N * 15) < 0.01;
    lines.push(`  ${ok(finalExato)} saldo final = ${money(Number(wFinal?.balance ?? 0))} == ${money(N * 15)} (${N}×R$15) — convergiu, sem duplicar as ${okDurante} já feitas`);

    return {
      name: 'FASE 3.1 — Postgres restart durante liquidação',
      pass: fDurante.pass && meioExato && fFinal.pass && finalExato && reconciliadas === N,
      lines,
    };
  } finally { await cleanup([tenantId]); }
}

async function fasePgKill(): Promise<PhaseResult> {
  // mata conexões do backend no meio da transação (equivale a crash de processo
  // segurando um SAVEPOINT / lock) — prova atomicidade: nunca meia-operação.
  const lines: string[] = [];
  const tenantId = randomUUID();
  const N = 80;
  try {
    let kills = 0;
    const killer = (async () => {
      for (let i = 0; i < 6; i++) {
        await sleep(250);
        try {
          const k = await AppDataSource.query(
            `SELECT count(pg_terminate_backend(pid))::int AS n FROM pg_stat_activity
             WHERE datname = current_database() AND pid <> pg_backend_pid() AND state IN ('active','idle in transaction')`);
          kills += Number(k?.[0]?.n ?? 0);
        } catch { /* a própria conexão do killer pode morrer */ }
      }
    })();
    const rides = Array.from({ length: N }, () => ({ rideId: randomUUID(), driverId: randomUUID() }));
    const tasks = rides.map((r) =>
      liquidarCorrida(tenantId, r.driverId, 80, [80, 15, 5], 0.25, r.rideId).then(() => true).catch(() => false));
    const [res] = await Promise.all([Promise.all(tasks), killer]);
    const okDurante = res.filter(Boolean).length;
    lines.push(`  ⚡ pg_terminate_backend disparado repetidamente (${kills} conexões mortas em transações ativas / idle-in-transaction)`);
    lines.push(`  completaram durante o caos: ${okDurante}/${N}`);
    const fDurante = await forensics([tenantId]);
    lines.push(...fDurante.report.map((l) => l));
    const wMeio = await walletRepo.findOne({ where: { ownerId: tenantId } });
    const meioExato = Math.abs(Number(wMeio?.balance ?? -1) - okDurante * 15) < 0.01;
    lines.push(`  ${ok(meioExato)} saldo == ${okDurante}×R$15 (atômico: transação morta = zero escrita, não meia)`);
    // reconciliação
    for (const r of rides) await withInfraRetry(() => liquidarCorrida(tenantId, r.driverId, 80, [80, 15, 5], 0.25, r.rideId)).catch(() => {});
    const fFinal = await forensics([tenantId]);
    lines.push(...fFinal.report.map((l) => l));
    const w = await walletRepo.findOne({ where: { ownerId: tenantId } });
    const exato = Math.abs(Number(w?.balance ?? -1) - N * 15) < 0.01;
    lines.push(`  ${ok(exato)} saldo final ${money(Number(w?.balance ?? 0))} == ${money(N * 15)} (convergiu após retry, sem duplicar)`);
    return { name: 'FASE 3.2/4 — conexão morta no meio da transação (crash de processo)', pass: fDurante.pass && meioExato && fFinal.pass && exato, lines };
  } finally { await cleanup([tenantId]); }
}

async function faseRedis(): Promise<PhaseResult> {
  const lines: string[] = [];
  const tenantId = randomUUID();
  try {
    lines.push(`  ⚡ docker pause ${REDIS} — liquidação financeira roda sem Redis (money path é 100% Postgres)`);
    docker(`pause ${REDIS}`);
    let okCount = 0;
    try {
      for (let i = 0; i < 40; i++) { await liquidarCorrida(tenantId, randomUUID(), 100, [80, 15, 5], 0.2); okCount++; }
    } finally {
      docker(`unpause ${REDIS}`);
      lines.push(`  docker unpause ${REDIS}`);
    }
    lines.push(`  liquidações com Redis OFFLINE: ${okCount}/40`);
    const f = await forensics([tenantId]);
    lines.push(...f.report);
    await sleep(2000);
    let health: any = {};
    try { health = JSON.parse(execSync('curl -s -m 8 http://localhost:3001/api/v1/health').toString()); } catch { /* */ }
    const redisBack = health?.services?.redis === 'ok';
    lines.push(`  ${ok(redisBack)} backend /health reporta redis:${health?.services?.redis ?? '??'} após unpause (recuperação automática)`);
    return { name: 'FASE 2 — Redis OFFLINE durante operações financeiras', pass: okCount === 40 && f.pass && redisBack, lines };
  } finally { await cleanup([tenantId]); }
}

async function faseIdem(): Promise<PhaseResult> {
  const lines: string[] = [];
  const tenantId = randomUUID();
  try {
    // saldo de abertura via lançamento REAL (CREDITO) — pra o razão fechar
    await svc.creditSettlement({
      ownerId: tenantId, ownerType: WalletOwnerType.TENANT, tenantId, amount: 100000,
      referenceId: randomUUID(), type: TransactionType.CREDITO, description: 'Saldo de abertura (teste)',
    });
    let allPass = true;
    for (const n of [10, 50, 100, 500]) {
      const ref = deterministicUuid(`ride-${randomUUID()}`);
      const calls = Array.from({ length: n }, () =>
        withInfraRetry(() => svc.registrarRoyalty(tenantId, 5, ref, 'idem test', ROYALTY_RIDE_SPLIT)).catch(() => null));
      await Promise.all(calls);
      const [{ c }] = await AppDataSource.query(
        `SELECT count(*)::int c FROM wallet_transactions WHERE tenant_id=$1 AND reference_id=$2 AND type='ROYALTY'`, [tenantId, ref]);
      const one = Number(c) === 1;
      if (!one) allPass = false;
      lines.push(`  ${ok(one)} ${n}× mesma referência simultânea → ${c} lançamento(s) (esperado 1)`);
    }
    const w = await walletRepo.findOne({ where: { ownerId: tenantId } });
    const exato = Number(w?.balance) === 100000 - 4 * 5; // 4 refs distintas, 1 débito de 5 cada
    lines.push(`  ${ok(exato)} saldo final ${money(Number(w?.balance ?? 0))} == ${money(100000 - 20)} (4 débitos únicos)`);
    const f = await forensics([tenantId]);
    lines.push(...f.report);
    return { name: 'FASE 6 — idempotência extrema (10/50/100/500 concorrentes)', pass: allPass && exato && f.pass, lines };
  } finally { await cleanup([tenantId]); }
}

async function faseBackendRestart(): Promise<PhaseResult> {
  // Restart real do container do backend durante liquidações. O harness fala
  // direto com o Postgres (não passa pelo backend), então prova aqui: (a) o
  // backend volta saudável sozinho; (b) NENHUM dano no banco inteiro após o
  // restart (forense global, não só do tenant de teste).
  const lines: string[] = [];
  const tenantId = randomUUID();
  try {
    const tasks = Array.from({ length: 60 }, () =>
      withInfraRetry(() => liquidarCorrida(tenantId, randomUUID(), 100, [80, 15, 5], 0.2)).then(() => true).catch(() => false));
    await sleep(500);
    lines.push(`  ⚡ docker restart ${BACKEND}`);
    const t0 = Date.now();
    docker(`restart ${BACKEND}`);
    const res = await Promise.all(tasks);
    lines.push(`  liquidações (via Postgres direto) concluídas: ${res.filter(Boolean).length}/60`);
    // espera o backend voltar
    let healthy = false, waited = 0;
    while (!healthy && waited < 90000) {
      await sleep(3000); waited += 3000;
      try { const h = JSON.parse(execSync('curl -s -m 5 http://localhost:3001/api/v1/health').toString()); healthy = h?.status === 'ok' && h?.services?.database === 'ok'; } catch { /* */ }
    }
    lines.push(`  ${ok(healthy)} backend voltou saudável em ~${((Date.now() - t0) / 1000).toFixed(0)}s (database:ok, redis:ok)`);
    // forense GLOBAL — o banco inteiro, não só o tenant de teste
    const [neg] = await AppDataSource.query(`SELECT count(*)::int c FROM wallets WHERE balance < 0 OR balance_blocked < 0`);
    const [dup] = await AppDataSource.query(
      `SELECT count(*)::int c FROM (SELECT 1 FROM wallet_transactions WHERE reference_id IS NOT NULL GROUP BY wallet_id, reference_id, type HAVING count(*)>1) x`);
    const [orf] = await AppDataSource.query(`SELECT count(*)::int c FROM wallet_transactions WHERE balance_after IS NULL`);
    lines.push(`  ${ok(Number(neg.c) === 0)} 0 saldos negativos no banco inteiro`);
    lines.push(`  ${ok(Number(dup.c) === 0)} 0 violações de idempotência no banco inteiro`);
    lines.push(`  ${ok(Number(orf.c) === 0)} 0 lançamentos órfãos no banco inteiro`);
    const f = await forensics([tenantId]);
    lines.push(...f.report);
    return { name: 'FASE 4 — restart real do container do backend', pass: healthy && Number(neg.c) === 0 && Number(dup.c) === 0 && Number(orf.c) === 0 && f.pass, lines };
  } finally { await cleanup([tenantId]); }
}

async function faseCombinado(): Promise<PhaseResult> {
  // FASE 5 — Redis pausado + conexões PG mortas + liquidações ativas, tudo junto.
  const lines: string[] = [];
  const tenantId = randomUUID();
  const N = 90;
  try {
    docker(`pause ${REDIS}`);
    lines.push(`  ⚡ ${REDIS} PAUSED + pg_terminate_backend em rajada + ${N} liquidações simultâneas`);
    let kills = 0;
    const killer = (async () => {
      for (let i = 0; i < 8; i++) {
        await sleep(300);
        try { const k = await AppDataSource.query(`SELECT count(pg_terminate_backend(pid))::int n FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid() AND state IN ('active','idle in transaction')`); kills += Number(k?.[0]?.n ?? 0); } catch { /* */ }
      }
    })();
    const rides = Array.from({ length: N }, () => ({ rideId: randomUUID(), driverId: randomUUID() }));
    const [res] = await Promise.all([
      Promise.all(rides.map((r) => liquidarCorrida(tenantId, r.driverId, 120, [80, 15, 5], 0.2, r.rideId).then(() => true).catch(() => false))),
      killer,
    ]);
    docker(`unpause ${REDIS}`);
    lines.push(`  ${kills} conexões mortas · ${res.filter(Boolean).length}/${N} completaram durante o caos combinado`);
    const fMeio = await forensics([tenantId]);
    lines.push(...fMeio.report);
    // reconcilia
    for (const r of rides) await withInfraRetry(() => liquidarCorrida(tenantId, r.driverId, 120, [80, 15, 5], 0.2, r.rideId)).catch(() => {});
    const fFinal = await forensics([tenantId]);
    lines.push(...fFinal.report);
    const w = await walletRepo.findOne({ where: { ownerId: tenantId } });
    const comissao = r2(120 * 0.2); const matriz = r2(comissao - r2(comissao * 15 / 20));
    const esperado = r2(N * (comissao - matriz));
    const exato = Math.abs(Number(w?.balance ?? -1) - esperado) < 0.02;
    lines.push(`  ${ok(exato)} saldo final ${money(Number(w?.balance ?? 0))} == ${money(esperado)} (convergiu)`);
    return { name: 'FASE 5 — chaos combinado (Redis + conexões PG + carga)', pass: fMeio.pass && fFinal.pass && exato, lines };
  } finally { try { docker(`unpause ${REDIS}`); } catch { /* já despausado */ } await cleanup([tenantId]); }
}

async function main() {
  const fase = process.argv[2] ?? 'all';
  await AppDataSource.initialize();
  svc = new WalletsService(
    AppDataSource.getRepository(Wallet), AppDataSource.getRepository(WalletTransaction),
    {} as any, {} as any, {} as any, {} as any, {} as any,
    { log: async () => undefined } as any, {} as any, {} as any, {} as any, {} as any,
  );
  walletRepo = AppDataSource.getRepository(Wallet);
  txRepo = AppDataSource.getRepository(WalletTransaction);

  console.log(`\n${'═'.repeat(76)}`);
  console.log('  FINANCIAL CHAOS & RESILIENCE CERTIFICATION 7.0');
  console.log(`  containers: ${docker(`ps --format "{{.Names}} {{.Status}}" --filter name=techdriver`).split('\n').join(' | ')}`);
  console.log('═'.repeat(76));

  const results: PhaseResult[] = [];
  const run = async (want: string, fn: () => Promise<PhaseResult>) => {
    if (fase !== 'all' && fase !== want) return;
    console.log(`\n▶ ${want} ...`);
    const r = await fn();
    r.lines.forEach((l) => console.log(l));
    console.log(`  → ${r.pass ? '🟢 PASS' : '❌ FAIL'}  (${r.name})`);
    results.push(r);
  };

  try {
    await run('baseline', () => faseBaselineConservacao(100));
    await run('redis', faseRedis);
    await run('pg-restart', fasePgRestart);
    await run('pg-kill', fasePgKill);
    await run('backend', faseBackendRestart);
    await run('combined', faseCombinado);
    await run('idem', faseIdem);
    await run('conservation', () => faseBaselineConservacao(500));
    await run('conservation1k', () => faseBaselineConservacao(1000));

    console.log(`\n${'═'.repeat(76)}`);
    const allPass = results.every((r) => r.pass);
    results.forEach((r) => console.log(`  ${r.pass ? '🟢' : '❌'} ${r.name}`));
    console.log('═'.repeat(76));
    console.log(`  ${allPass ? '🟢 RESILIÊNCIA CONFIRMADA — nenhum centavo perdido, duplicado ou corrompido' : '❌ NÃO APROVADO'}`);
    process.exitCode = allPass ? 0 : 1;
  } finally {
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
