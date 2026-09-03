/* eslint-disable no-console */
/**
 * GATE 11.5 — FASE 7 · RECUPERAÇÃO.
 * Dispara um backfill pesado e MATA o backend no meio (docker kill). Depois
 * sobe de novo e roda o backfill outra vez. Prova:
 *  - o backfill morto NÃO deixa lixo: cada dia é uma txn, dia parcial some,
 *    dias completos ficam;
 *  - retomar é idempotente — snapshot do rollup byte-a-byte igual ao de um
 *    backfill que rodou inteiro sem interrupção;
 *  - reconciliação final = R$ 0,00.
 */
import { execSync } from 'child_process';
import { API, get, post, login, seedTenant, seedUser, seedHistorico, preLimparGate, backfillEsperar, limpar, AppDataSource, randomUUID } from '../gate11/_lib';

const DOCKER = process.env.DOCKER_BIN || 'docker';
const BE = process.env.BACKEND_CTN || 'techdriver_backend';
const sh = (c: string) => execSync(c, { stdio: 'pipe' }).toString().trim();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function backendUp(timeoutMs = 120000): Promise<boolean> {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(`${API}/health`);
      if (r.status === 200) return true;
    } catch { /* ainda subindo */ }
    await sleep(2000);
  }
  return false;
}

async function loginRetry(email: string, tentativas = 8): Promise<string | undefined> {
  for (let i = 0; i < tentativas; i++) {
    const t = await login(email).catch(() => undefined);
    if (t) return t;
    await sleep(2000);
  }
  return undefined;
}

async function statusRollup(tk: string, tid: string) {
  const r = await get('/analytics/rollup/status?tenantId=' + tid, tk).catch(() => ({ body: {} } as any));
  return r.body?.data ?? {};
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  await preLimparGate(db);
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; };

  const T = randomUUID();
  const masterId = randomUUID(), eMaster = `g115r-m-${masterId.slice(0, 8)}@x.test`;
  // 2º master: _lib.login só cobre o 1º login (MFA setup). Um relogin do MESMO
  // usuário cai no fluxo mfa-required e falha. Cada login = usuário fresco.
  const master2Id = randomUUID(), eMaster2 = `g115r-m2-${master2Id.slice(0, 8)}@x.test`;

  try {
    await seedUser(db, masterId, eMaster, 'MASTER_ADMIN', null);
    await seedUser(db, master2Id, eMaster2, 'MASTER_ADMIN', null);
    await seedTenant(db, T, 'Rec');
    await seedUser(db, randomUUID(), `g115r-${T.slice(0, 8)}@x.test`, 'TENANT_ADMIN', T);
    console.log('  seed 250k corridas em 300 dias...');
    await seedHistorico(db, T, 250_000, 300);
    await db.query('ANALYZE corridas'); await db.query('ANALYZE payments');

    const tkM = await loginRetry(eMaster);
    if (!tkM) throw new Error('sem master');
    const ontem = new Date(Date.now() - 86400000);
    const ontemStr = `${ontem.getFullYear()}-${String(ontem.getMonth() + 1).padStart(2, '0')}-${String(ontem.getDate()).padStart(2, '0')}`;

    // ── 1. enfileira o backfill (job BullMQ) e mata o backend no meio ─
    console.log('  enfileirando backfill e matando o backend enquanto o job roda...');
    const enq = await post('/analytics/rollup/backfill', tkM, {});
    ok('§7 backfill: 202 (job enfileirado, não roda síncrono no request)', enq.status === 202);
    // espera o worker processar alguns dias
    let parcial = 0;
    for (let i = 0; i < 20 && parcial < 5; i++) {
      await sleep(1000);
      [{ parcial }] = await db.query('SELECT COUNT(*)::int parcial FROM analytics_rollup_diario WHERE tenant_id=$1', [T]);
    }
    console.log(`    rollup no momento do kill: ${parcial} linhas`);
    ok('§7 kill no meio: o job de backfill estava processando (rollup parcial > 0)', parcial > 0);
    sh(`${DOCKER} kill ${BE}`);
    console.log('    backend morto (docker kill) — worker BullMQ junto.');

    // nenhuma linha inconsistente com a origem entre as que sobraram (txn por dia)
    const [{ bad }] = await db.query(
      `SELECT COUNT(*)::int bad FROM analytics_rollup_diario r
       WHERE r.tenant_id=$1 AND r.corridas_total <> (
         SELECT COUNT(*) FROM corridas c WHERE c.tenant_id=$1 AND c.created_at >= r.dia AND c.created_at < r.dia + 1)`, [T]);
    ok('§7 pós-kill: toda linha materializada bate com a origem (txn por dia, sem dia parcial)', bad === 0);

    // ── 2. sobe o backend — BullMQ retoma o job travado (stalled) sozinho ─
    sh(`${DOCKER} start ${BE}`);
    console.log('  aguardando backend voltar + BullMQ retomar o job stalled...');
    const up = await backendUp();
    ok('§7 backend reinicia sozinho após kill', up);
    if (!up) throw new Error('backend não voltou');

    const tk2 = await loginRetry(eMaster2);
    if (!tk2) throw new Error('sem master pós-restart');

    // NÃO re-enfileira: espera o job stalled ser retomado pelo próprio BullMQ.
    let completou = false;
    for (let i = 0; i < 120 && !completou; i++) {
      await sleep(3000);
      const st = await statusRollup(tk2, T);
      completou = st.backfillEmAndamento === false && String(st.ultimoDia ?? '') >= ontemStr;
      if (i % 5 === 0) console.log(`    status: ultimoDia=${st.ultimoDia} emAndamento=${st.backfillEmAndamento} (alvo ${ontemStr})`);
    }
    ok('§7 retomada AUTOMÁTICA: BullMQ retoma o job travado e o backfill chega a D-1 sem re-enfileirar', completou);

    const snap1 = (await db.query(
      `SELECT md5(string_agg(t,'|' ORDER BY t)) h, COUNT(*)::int n FROM (
         SELECT dia::text||corridas_total||corridas_finalizadas||receita_bruta t FROM analytics_rollup_diario WHERE tenant_id=$1) x`, [T]))[0];

    // roda de novo (novo job) — tem que dar o MESMO snapshot
    await backfillEsperar(tk2, { alvo: ontemStr });
    const snap2 = (await db.query(
      `SELECT md5(string_agg(t,'|' ORDER BY t)) h, COUNT(*)::int n FROM (
         SELECT dia::text||corridas_total||corridas_finalizadas||receita_bruta t FROM analytics_rollup_diario WHERE tenant_id=$1) x`, [T]))[0];
    ok('§7 idempotência pós-recuperação: snapshot do rollup idêntico após novo backfill completo', snap1.h === snap2.h && snap1.n === snap2.n);

    // ── 3. reconciliação final ──────────────────────────────────────
    const rec = await get(`/analytics/rollup/reconciliacao?tenantId=${T}`, tk2);
    ok('§7 estado final EXATO: reconciliação R$ 0,00 (ok:true, 0 divergência)',
      rec.status === 200 && rec.body?.data?.ok === true && (rec.body?.data?.divergencias?.length ?? 0) === 0);
  } catch (e) {
    console.error(e); ok('execução sem exceção', false);
    try { sh(`${DOCKER} start ${BE}`); await backendUp(); } catch { /* ignore */ }
  } finally {
    await limpar(db, [T]).catch(() => {});
  }

  const total = Object.keys(R).length;
  console.log(`\n${'═'.repeat(96)}\n  GATE 11.5 · FASE 7 — RECUPERAÇÃO (${total} verificações)\n${'═'.repeat(96)}`);
  let all = true;
  for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
  console.log('═'.repeat(96));
  console.log(`  ${all ? '🟢 KILL NO MEIO DO BACKFILL · RETOMADA IDEMPOTENTE · ESTADO FINAL EXATO' : '❌ FALHA'}`);
  await AppDataSource.destroy().catch(() => {});
  process.exit(all ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
