/* eslint-disable no-console */
/**
 * GATE 4 — Chaos de processo REAL (prompt §19/§20).
 * Um processo-filho (ts-node) abre a MESMA transação de fechamento que o backend
 * abriria (advisory xact lock + SELECT FOR UPDATE + snapshot + save, tudo numa
 * transação) e é MORTO com SIGKILL em 7 pontos distintos do fluxo:
 *   1 antes do INSERT ON CONFLICT   2 depois   3 dentro da txn, antes do lock
 *   4 depois do lock                5 durante a agregação da DRE
 *   6 depois do snapshot, antes do save   7 depois do save, antes do COMMIT
 * Depois de cada morte:
 *   - o Postgres tem que estar íntegro (0 período FECHADO sem snapshot,
 *     0 EM_FECHAMENTO preso, ≤1 linha por (tenant,mês));
 *   - um retry tem que convergir para exatamente 1 FECHADO com snapshot;
 *   - a DRE recomputada tem que bater com o snapshot.
 *
 *   NODE_ENV=test DB_PASSWORD=... DB_PORT=5434 DB_HOST=localhost \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/controladoria/gate4-crash.ts
 */
import 'reflect-metadata';
import { spawn } from 'child_process';
import * as path from 'path';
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
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ANO = 2026, MES = 5;

// ── modo filho: abre a transação de fechamento e sinaliza cada fase no stdout ──
async function child() {
  const killAt = Number(process.env.KILL_AT);
  const T = process.env.T!;
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const say = (p: number) => { console.log(`PHASE ${p}`); };

  say(0);
  if (killAt === 1) { await sleep(5000); }
  await db.query(
    `INSERT INTO controladoria_periodos (id, tenant_id, ano, mes, status, created_at, updated_at)
     VALUES (uuid_generate_v4(), $1, $2, $3, 'ABERTO', now(), now())
     ON CONFLICT (COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid), ano, mes) DO NOTHING`,
    [T, ANO, MES],
  );
  say(2);
  if (killAt === 2) { await sleep(5000); }

  await db.transaction(async (manager) => {
    say(3);
    if (killAt === 3) { await sleep(5000); }
    const chave = `controladoria:${T}:${ANO}:${String(MES).padStart(2, '0')}`;
    await manager.query(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, [chave]);
    say(4);
    if (killAt === 4) { await sleep(5000); }

    const per = await manager.getRepository(ControladoriaPeriodo)
      .createQueryBuilder('p').setLock('pessimistic_write')
      .where('COALESCE(p.tenant_id, :z) = COALESCE(:t, :z) AND p.ano = :a AND p.mes = :m',
        { z: '00000000-0000-0000-0000-000000000000', t: T, a: ANO, m: MES })
      .getOne();

    say(5);
    if (killAt === 5) { await sleep(5000); }
    const agg = new ControladoriaAggregationService(
      manager.getRepository(ControladoriaLancamento) as any, manager.getRepository(Setting) as any);
    const snap = await agg.dreTenant(T, ANO, MES, 'competencia', manager);

    say(6);
    if (killAt === 6) { await sleep(5000); }
    per!.status = 'FECHADO' as any;
    per!.fechadoEm = new Date();
    per!.snapshotDre = snap as any;
    await manager.getRepository(ControladoriaPeriodo).save(per!);

    say(7);
    if (killAt === 7) { await sleep(5000); }
  });
  say(99); // COMMIT ok
  await AppDataSource.destroy();
}

async function parent() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const agg = new ControladoriaAggregationService(
    AppDataSource.getRepository(ControladoriaLancamento), AppDataSource.getRepository(Setting));
  const svc = new ControladoriaService(
    AppDataSource.getRepository(ControladoriaCentroCusto),
    AppDataSource.getRepository(ControladoriaLancamento),
    AppDataSource.getRepository(ControladoriaPeriodo),
    AppDataSource.getRepository(Setting),
    { log: async () => undefined } as any,
    agg,
  );
  const admin = { role: Role.TENANT_ADMIN, tenantId: '', sub: randomUUID() } as any;
  const results: Record<string, boolean> = {};
  const T = randomUUID();
  admin.tenantId = T;

  try {
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',now(),now())`,
      [T, 'G4C', `g4c-${T.slice(0, 8)}`, `g4c@x.test`]);
    const wid = randomUUID();
    await db.query(`INSERT INTO wallets (id,owner_id,owner_type,tenant_id,balance,balance_blocked) VALUES ($1,$2,'TENANT',$3,0,0)`, [wid, T, T]);
    await db.query(`INSERT INTO wallet_transactions (id,wallet_id,tenant_id,type,amount,balance_after,status,reference_id,description,created_at)
      VALUES ($1,$2,$3,'COMISSAO',8000,8000,'CONCLUIDO',$4,'base',$5)`, [randomUUID(), wid, T, randomUUID(), `${ANO}-0${MES}-10 12:00:00`]);
    await svc.createLancamento(T, { tipo: 'DESPESA' as any, descricao: 'desp-crash', categoria: 'x', valor: 1234.56, data: `${ANO}-0${MES}-15`, competencia: `${ANO}-0${MES}` } as any, admin);

    const self = path.resolve(__dirname, 'gate4-crash.ts');
    for (const killAt of [1, 2, 3, 4, 5, 6, 7]) {
      await db.query(`DELETE FROM controladoria_periodos WHERE tenant_id=$1`, [T]);

      // sobe o filho e mata assim que ele passar da fase alvo
      const kid = spawn(process.execPath,
        ['-r', 'ts-node/register', '-r', 'tsconfig-paths/register', self, '--child'],
        { env: { ...process.env, KILL_AT: String(killAt), T, TS_NODE_TRANSPILE_ONLY: '1' }, stdio: ['ignore', 'pipe', 'inherit'] });
      let killed = false;
      await new Promise<void>((resolve) => {
        kid.stdout.on('data', (buf) => {
          for (const line of String(buf).split('\n')) {
            const m = /PHASE (\d+)/.exec(line);
            if (m && Number(m[1]) === killAt && !killed) {
              killed = true;
              setTimeout(() => { kid.kill('SIGKILL'); resolve(); }, 150);
            }
          }
        });
        kid.on('exit', () => resolve());
        setTimeout(() => { if (!killed) { kid.kill('SIGKILL'); resolve(); } }, 30000);
      });
      await sleep(600); // deixa o Postgres detectar a queda da conexão e fazer rollback

      // 1. integridade pós-crash
      const [{ closedvazio }] = await db.query(`SELECT count(*)::int closedvazio FROM controladoria_periodos WHERE tenant_id=$1 AND status='FECHADO' AND snapshot_dre IS NULL`, [T]);
      const [{ preso }] = await db.query(`SELECT count(*)::int preso FROM controladoria_periodos WHERE tenant_id=$1 AND status='EM_FECHAMENTO'`, [T]);
      const [{ linhas }] = await db.query(`SELECT count(*)::int linhas FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [T, ANO, MES]);
      const integro = Number(closedvazio) === 0 && Number(preso) === 0 && Number(linhas) <= 1;

      // 2. retry converge
      let retryOk = false; let snap: any;
      for (let i = 0; i < 30; i++) {
        try { const p = await svc.fecharPeriodo(admin, T, ANO, MES); snap = p.snapshotDre; retryOk = true; break; }
        catch { await sleep(300); }
      }
      const [{ fechados }] = await db.query(`SELECT count(*)::int fechados FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3 AND status='FECHADO' AND snapshot_dre IS NOT NULL`, [T, ANO, MES]);
      const [{ total }] = await db.query(`SELECT count(*)::int total FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [T, ANO, MES]);

      // 3. DRE recomputa == snapshot
      const dre = await agg.dreTenant(T, ANO, MES, 'competencia');
      const bate = snap && near(dre.resultadoOperacional, snap.resultadoOperacional) && near(dre.despesas, snap.despesas);

      const passou = integro && retryOk && Number(fechados) === 1 && Number(total) === 1 && !!bate;
      results[`Crash na fase ${killAt}: PG íntegro + retry converge p/ 1 FECHADO c/ snapshot + DRE bate`] = passou;
      console.log(`  killAt=${killAt}: closedvazio=${closedvazio} preso=${preso} linhas(pós)=${linhas} → fechados=${fechados} total=${total} DRE==snap=${!!bate} ${ok(passou)}`);
    }

    console.log(`\n${'═'.repeat(74)}\n  VERIFICAÇÕES GATE 4 — CHAOS DE PROCESSO\n${'═'.repeat(74)}`);
    let all = true;
    for (const [k, v] of Object.entries(results)) { console.log(`  ${ok(v)}  ${k}`); if (!v) all = false; }
    console.log('═'.repeat(74));
    console.log(`  ${all ? '🟢 GATE 4 — CRASH MID-FECHAMENTO NÃO CORROMPE, RETRY CONVERGE' : '❌ FALHA'}`);
    process.exitCode = all ? 0 : 1;
  } finally {
    await db.query(`DELETE FROM controladoria_periodos WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM controladoria_lancamentos WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM wallet_transactions WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM wallets WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM tenants WHERE id=$1`, [T]).catch(() => {});
    console.log('[cleanup] cenário Gate 4 chaos removido.');
    await AppDataSource.destroy().catch(() => {});
  }
}

if (process.argv.includes('--child')) child().catch((e) => { console.error(e); process.exit(1); });
else parent().catch((e) => { console.error(e); process.exit(1); });
