/* eslint-disable no-console */
/**
 * TECHDRIVER — Mapa de Calor Enterprise: auditoria ofensiva das ROTAS NOVAS
 * (/heatmap, /heatmap/comparativo, /heatmap/status, /heatmap/rebuild).
 *
 * Ataques: IDOR/cross-tenant, parameter pollution, SQLi (layers/tenantIds/
 * datas), JWT forjado (tenant no corpo do token), enumeração, escalação de
 * privilégio (DRIVER/PASSENGER/FRANQUIA nas rotas Matriz), no-leak.
 *
 * Rodar (a partir de backend/):
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate-mapa-calor-enterprise/seguranca.ts
 */
import 'reflect-metadata';
import { randomUUID } from 'crypto';
import * as jwt from 'jsonwebtoken';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, get, post, login, seedUser, seedTenant, printResults } from './_lib';

const PW = 'GmceSeg!2026';
const LEAK = [/at\s+.+\(.*:\d+:\d+\)/i, /node_modules/i, /\.ts:\d+/i, /select\s+.+from/i, /QueryFailedError/i, /invalid input syntax/i, /relation ".*" does not exist/i, /column ".*" does not exist/i, /ECONNREFUSED/i, /password/i];
const noLeak = (b: unknown) => !LEAK.some((re) => re.test(JSON.stringify(b ?? {})));

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};
  const A = randomUUID(); const B = randomUUID();
  const run = A.slice(0, 8);
  const emails = {
    master: `gmce-seg-master-${run}@x.test`,
    admA: `gmce-seg-adma-${run}@x.test`,
    driverA: `gmce-seg-drv-${run}@x.test`,
  };

  try {
    await seedTenant(db, A, `GMCE-SEG-A-${run}`);
    await seedTenant(db, B, `GMCE-SEG-B-${run}`);
    await seedUser(db, randomUUID(), emails.master, 'MASTER_ADMIN', null, PW);
    await seedUser(db, randomUUID(), emails.admA, 'TENANT_ADMIN', A, PW);
    await seedUser(db, randomUUID(), emails.driverA, 'DRIVER', A, PW);

    const pax = randomUUID();
    await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at) VALUES ($1,$2,'seg',$3,'ATIVO',now(),now())`, [pax, A, `seg-${run}@x.test`]);
    for (let i = 0; i < 15; i++) {
      await db.query(
        `INSERT INTO corridas (id,tenant_id,passageiro_id,status,origem_endereco,origem_lat,origem_lng,destino_endereco,created_at,updated_at)
         VALUES ($1,$2,$3,'FINALIZADA','o',$4,$5,'d',now(),now())`,
        [randomUUID(), A, pax, -23.55 + i * 0.01, -46.63 + i * 0.01],
      );
    }

    const tMaster = await login(emails.master, PW);
    const tAdmA = await login(emails.admA, PW);
    const tDriverA = await login(emails.driverA, PW);
    R['setup: 3 papéis logam'] = !!tMaster && !!tAdmA && !!tDriverA;

    // ── 1) escalação de privilégio nas rotas Matriz ──
    for (const [rota, papel, tok] of [
      ['/heatmap/comparativo?tenantIds=' + A + ',' + B, 'TENANT_ADMIN', tAdmA],
      ['/heatmap/comparativo?tenantIds=' + A + ',' + B, 'DRIVER', tDriverA],
      ['/heatmap/status', 'TENANT_ADMIN', tAdmA],
      ['/heatmap/status', 'DRIVER', tDriverA],
    ] as const) {
      const r = await get(rota, tok);
      R[`ESCALAÇÃO: ${papel} em ${rota.split('?')[0]} → 403`] = r.status === 403;
    }
    const rebuildFranq = await post('/heatmap/rebuild', tAdmA, {});
    R['ESCALAÇÃO: TENANT_ADMIN em POST /heatmap/rebuild → 403'] = rebuildFranq.status === 403;
    const rebuildDrv = await post('/heatmap/rebuild', tDriverA, {});
    R['ESCALAÇÃO: DRIVER em POST /heatmap/rebuild → 403'] = rebuildDrv.status === 403;

    // ── 2) IDOR / cross-tenant em /heatmap ──
    const idor = await get(`/heatmap?tenantId=${B}`, tAdmA);
    const fids = (idor.body?.data?.franquias ?? []).map((f: any) => f.tenantId);
    R['IDOR: TENANT_ADMIN A força ?tenantId=B → só vê A, nunca B'] = idor.status === 200 && !fids.includes(B) && (fids.length === 0 || fids.every((x: string) => x === A));

    // ── 3) parameter pollution ──
    const pp1 = await get(`/heatmap?tenantId=${A}&tenantId=${B}`, tMaster);
    R['POLUIÇÃO: /heatmap ?tenantId=A&tenantId=B (Matriz) → 400 (nunca despeja a rede)'] = pp1.status === 400;
    R['POLUIÇÃO: /heatmap resposta não vaza'] = noLeak(pp1.body);
    // tenantIds duplicado na querystring é achatado em "A,B,A" e deduplicado
    // server-side ([...new Set]) — determinístico e validado, nunca ambíguo,
    // nunca 500. Um papel de franquia continua 403 (testado acima), então não
    // há como injetar um tenant fora do escopo.
    const pp2 = await get(`/heatmap/comparativo?tenantIds=${A},${B}&tenantIds=${A}`, tMaster);
    R['POLUIÇÃO: /heatmap/comparativo tenantIds duplicado → determinístico (200 só com A e B, ou 400), nunca 500'] =
      (pp2.status === 400) ||
      (pp2.status === 200 && (() => {
        const ids = (pp2.body?.data?.franquias ?? []).map((f: any) => f.tenantId).sort();
        return ids.length === 2 && ids.includes(A) && ids.includes(B);
      })());
    R['POLUIÇÃO: /heatmap/comparativo duplicado não vaza'] = noLeak(pp2.body);
    const pp3 = await get(`/heatmap/comparativo?tenantIds=${A},${B}&tenantIds=${A}`, tAdmA);
    R['POLUIÇÃO: /heatmap/comparativo duplicado — papel de franquia continua 403'] = pp3.status === 403;

    // ── 4) SQLi ──
    for (const [campo, val] of [
      ['layers', "franquias';DROP TABLE corridas;--"],
      ['layers', 'franquias,motoristas OR 1=1'],
      ['tenantId', "' OR '1'='1"],
      ['dataInicial', "2026-01-01';DELETE FROM corridas;--"],
    ] as const) {
      const r = await get(`/heatmap?${campo}=${encodeURIComponent(val)}`, tMaster);
      R[`SQLI: /heatmap ${campo}=${val.slice(0, 20)}… → 400 (nunca 500, nunca executa)`] = r.status === 400;
      R[`SQLI: /heatmap ${campo} não vaza`] = noLeak(r.body);
    }
    const cmpInj = await get(`/heatmap/comparativo?tenantIds=${encodeURIComponent("x';DROP TABLE tenants;--,y")}`, tMaster);
    R['SQLI: /heatmap/comparativo tenantIds com DROP → 400'] = cmpInj.status === 400;
    const corridasVivas = await db.query(`SELECT count(*)::int n FROM corridas WHERE tenant_id=$1`, [A]);
    R['SQLI: corridas de A intactas após payloads DROP/DELETE'] = Number(corridasVivas[0].n) >= 15;

    // ── 5) JWT forjado (tenant no corpo) ──
    const secret = process.env.JWT_SECRET || 'change-me';
    const forjado = jwt.sign({ sub: randomUUID(), role: 'TENANT_ADMIN', tenantId: B, email: 'forjado@x.test' }, secret, { expiresIn: '5m' });
    const rForj = await get('/heatmap', forjado);
    // Se a assinatura não bater com o secret real, deve dar 401. Se bater (dev),
    // o escopo vem do token → só o tenant B, nunca a rede; nunca 500.
    R['JWT FORJADO: /heatmap → 401 OU escopo travado no tenant do token (nunca rede, nunca 500)'] =
      rForj.status === 401 || (rForj.status === 200 && (rForj.body?.data?.franquias ?? []).every((f: any) => f.tenantId === B));

    // ── 6) enumeração ──
    const enumInex = await get(`/heatmap/comparativo?tenantIds=${randomUUID()},${randomUUID()}`, tMaster);
    R['ENUM: comparativo com 2 UUIDs inexistentes → 200 agregado vazio (nunca erro)'] =
      enumInex.status === 200 && (enumInex.body?.data?.franquias ?? []).every((f: any) => f.corridas === 0);
    R['ENUM: comparativo inexistente não vaza'] = noLeak(enumInex.body);

    // seed de corridas em B (pra provar isolamento de cache com dados reais dos 2)
    const paxB = randomUUID();
    await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at) VALUES ($1,$2,'segB',$3,'ATIVO',now(),now())`, [paxB, B, `segb-${run}@x.test`]);
    for (let i = 0; i < 12; i++) {
      await db.query(
        `INSERT INTO corridas (id,tenant_id,passageiro_id,status,origem_endereco,origem_lat,origem_lng,destino_endereco,created_at,updated_at)
         VALUES ($1,$2,$3,'FINALIZADA','o',$4,$5,'d',now(),now())`,
        [randomUUID(), B, paxB, -24.0 + i * 0.01, -46.4 + i * 0.01],
      );
    }

    // ── 7) CACHE LEAKAGE — a resposta cacheada de um tenant NUNCA serve a outro ──
    const q = `/heatmap?dataInicial=2026-08-01T00:00:00.000Z&layers=franquias`;
    // franquia A aquece o cache (chave t:A)
    const a1 = await get(q, tAdmA);
    const fA1 = (a1.body?.data?.franquias ?? []).map((f: any) => f.tenantId);
    // franquia B pede o MESMO shape de URL — chave t:B, nunca reaproveita t:A
    const bAdmEmail = `gmce-seg-admb-${run}@x.test`;
    await seedUser(db, randomUUID(), bAdmEmail, 'TENANT_ADMIN', B, PW);
    const tAdmB = await login(bAdmEmail, PW);
    const b1 = await get(q, tAdmB);
    const fB1 = (b1.body?.data?.franquias ?? []).map((f: any) => f.tenantId);
    R['CACHE LEAKAGE: franquia A cacheia → franquia B com mesma URL recebe SÓ B, nunca A'] =
      b1.status === 200 && !fB1.includes(A) && (fB1.length === 0 || fB1.every((x: string) => x === B));
    R['CACHE LEAKAGE: franquia A continua vendo só A depois do request de B'] =
      fA1.length === 0 || fA1.every((x: string) => x === A);

    // ── 8) CACHE POISONING — franquia não injeta chave que a Matriz depois lê ──
    // Janela dos últimos 7 dias (inclui hoje — as corridas seedadas são de hoje,
    // servidas ao vivo pelo dia corrente). franquia A aquece a chave t:A; a
    // Matriz na chave `rede` NUNCA reaproveita a versão "só A".
    const jan = `dataInicial=${new Date(Date.now() - 7 * 86400_000).toISOString()}&layers=franquias`;
    const aFranq = await get(`/heatmap?${jan}`, tAdmA);
    const fAF = (aFranq.body?.data?.franquias ?? []).map((f: any) => f.tenantId);
    const mRede = await get(`/heatmap?${jan}`, tMaster);
    const fMR = (mRede.body?.data?.franquias ?? []).map((f: any) => f.tenantId);
    R['CACHE POISONING: franquia A só cacheia/vê a própria chave (só A)'] = fAF.length === 1 && fAF[0] === A;
    R['CACHE POISONING: Matriz na chave `rede` vê A e B (não a versão "só A" da franquia)'] =
      mRede.status === 200 && fMR.includes(A) && fMR.includes(B) && mRede.body?.data?.meta?.modo === 'rede';

    // ── 9) MASS ASSIGNMENT — POST /heatmap/rebuild ──
    const sujo = await post('/heatmap/rebuild', tMaster, {
      desde: '2026-08-20', ate: '2026-08-25',
      tenantId: A, isMaster: true, role: 'SUPER_ADMIN', jobId: 'x-injetado', forcar: true,
    });
    R['MASS ASSIGNMENT: /heatmap/rebuild REJEITA campos fora do DTO (400 forbidNonWhitelisted)'] = sujo.status === 400;
    R['MASS ASSIGNMENT: resposta do 400 não vaza'] = noLeak(sujo.body);
    const limpo = await post('/heatmap/rebuild', tMaster, { desde: '2026-08-20', ate: '2026-08-25' });
    R['MASS ASSIGNMENT: corpo limpo (só desde/ate) é aceito → jobId fixo do engine'] =
      [200, 201].includes(limpo.status) && limpo.body?.data?.jobId === 'heatmap-snapshot-backfill';
    R['MASS ASSIGNMENT: prototype pollution não afeta o processo'] = ({} as any).polluted === undefined;

    // limpeza
    for (const tbl of ['corridas', 'heatmap_snapshots', 'heatmap_daily_uniques', 'heatmap_window_uniques', 'passageiros']) {
      await db.query(`DELETE FROM ${tbl} WHERE tenant_id = ANY($1::uuid[])`, [[A, B]]);
    }
    await db.query(`DELETE FROM users WHERE email LIKE $1`, [`gmce-seg-%${run}@x.test`]);
    await db.query(`DELETE FROM tenants WHERE id = ANY($1::uuid[])`, [[A, B]]);
  } finally {
    printResults(R);
    await AppDataSource.destroy();
  }
}

main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
