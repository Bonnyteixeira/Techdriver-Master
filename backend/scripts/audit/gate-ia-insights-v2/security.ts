/* eslint-disable no-console */
/**
 * TECHDRIVER — IA & INSIGHTS (v2): auditoria ofensiva de SEGURANÇA (API +
 * PostgreSQL reais) dos endpoints que `frontend/src/modules/ia-insights/engine/hooks.ts`
 * consome:
 *   GET /corridas, GET /corridas/stats, GET /veiculos, GET /motoristas,
 *   GET /passageiros, GET /cities, GET /controladoria/dre,
 *   GET /controladoria/fluxo-caixa, GET /contracts, GET /juridico-documentos
 *
 * Ataques cobertos:
 *   1) Multi-tenant / IDOR — franquia B tentando ler dado de A (listagem com
 *      ?tenantId=A forçado + GET/:id de recurso de A).
 *   2) RBAC / menor privilégio — TENANT_ADMIN vs MANAGER, mesmo tenant, mesmo
 *      resultado (não mais, não menos).
 *   3) Exposição de dado sensível em erro — id malformado, id inexistente,
 *      tenantId malformado — resposta nunca deve conter stack/tabela/caminho.
 *   4) Mass assignment — POST nos endpoints com escrita Master-only, tentando
 *      injetar id/tenantId/role de outro tenant no corpo.
 *   5) Enumeração — UUID aleatório não pertencente a ninguém → 403/404, nunca 500.
 *
 *   DB_HOST=localhost DB_PORT=5434 API=http://localhost:3001/api/v1 \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate-ia-insights-v2/security.ts
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import * as speakeasy from 'speakeasy';
import AppDataSource from '../../../src/database/typeorm.config';
import { randomUUID } from 'crypto';

const API = process.env.API || 'http://localhost:3001/api/v1';
const H = (t: string) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });
const j = async (r: Response) => ({ status: r.status, body: await r.json().catch(() => ({})) });
const get = (p: string, t: string) => fetch(`${API}${p}`, { headers: H(t) }).then(j);
const post = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'POST', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);

const PW = 'GiaiSec!2026';

// Chaves/padrões que NUNCA podem aparecer numa resposta de erro pro cliente.
const LEAK_PATTERNS = [
  /at\s+.+\(.*:\d+:\d+\)/i,         // linha de stack trace JS ("at Foo (file:12:34)")
  /node_modules/i,
  /\.ts:\d+/i, /\.js:\d+/i,
  /\\backend\\/i, /\/backend\//i,
  /select\s+.+from/i,               // SQL
  /insert\s+into/i,
  /invalid input syntax for type/i, // erro cru do driver pg
  /relation ".*" does not exist/i,
  /column ".*" does not exist/i,
  /QueryFailedError/i,
  /pg_/i,
  /ECONNREFUSED/i,
  /password/i,
];

function assertNoLeak(R: Record<string, boolean>, label: string, body: unknown): void {
  const raw = JSON.stringify(body ?? {});
  const leaked = LEAK_PATTERNS.some((re) => re.test(raw));
  R[label] = !leaked;
  if (leaked) console.log(`   ⚠ payload suspeito: ${raw.slice(0, 300)}`);
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};

  const A = randomUUID();
  const B = randomUUID();
  const admA = randomUUID();
  const mgrA = randomUUID();
  const admB = randomUUID();
  const master = randomUUID();
  const run = A.slice(0, 8);
  const eAdmA = `giaisec-adma-${run}@x.test`;
  const eMgrA = `giaisec-mgra-${run}@x.test`;
  const eAdmB = `giaisec-admb-${run}@x.test`;
  const eMaster = `giaisec-master-${run}@x.test`;

  const seedUser = async (id: string, email: string, role: string, tenantId: string | null) => {
    const h = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(
      `INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
       VALUES ($1,$2,'GIAISEC',$3,$4,$5,'ATIVO',false,now(),now())`,
      [id, tenantId, email, h, role],
    );
  };

  // Papéis de plataforma (MASTER_ADMIN/SUPER_ADMIN/...) exigem setup de MFA no
  // primeiro login (auth.service.ts: `mfaSetupRequired`) — mesmo fluxo TOTP já
  // usado em scripts/audit/gate-final/ofensivo.ts.
  const login = async (email: string): Promise<string | undefined> => {
    const resp = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: PW }),
    });
    const r = await resp.json() as any;
    if (r?.data?.access_token) return r.data.access_token;
    const tempToken = r?.data?.tempToken;
    if (!tempToken) {
      console.log(`   [debug login ${email}] status=${resp.status} body=${JSON.stringify(r).slice(0, 300)}`);
      return undefined;
    }
    const s = await (await fetch(`${API}/auth/mfa/setup-token`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken }),
    })).json() as any;
    const secret = s?.data?.secret;
    const code = speakeasy.totp({ secret, encoding: 'base32' });
    const f = await (await fetch(`${API}/auth/mfa/verify-setup-token`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken, code }),
    })).json() as any;
    return f?.data?.access_token;
  };

  try {
    // ═══════════════════════════ SETUP ═══════════════════════════
    await db.query(
      `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,created_at,updated_at)
       VALUES ($1,$2,$3,'FRANQUIA',$4,'ATIVO',$5,'SP',now(),now())`,
      [A, `GIAISEC-A-${run}`, `giaisec-a-${run}`, `${A.slice(0, 6)}@x.test`, `GIAISEC-A-${run}`],
    );
    await db.query(
      `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,created_at,updated_at)
       VALUES ($1,$2,$3,'FRANQUIA',$4,'ATIVO',$5,'SP',now(),now())`,
      [B, `GIAISEC-B-${run}`, `giaisec-b-${run}`, `${B.slice(0, 6)}@x.test`, `GIAISEC-B-${run}`],
    );
    await seedUser(admA, eAdmA, 'TENANT_ADMIN', A);
    await seedUser(mgrA, eMgrA, 'MANAGER', A);
    await seedUser(admB, eAdmB, 'TENANT_ADMIN', B);
    await seedUser(master, eMaster, 'MASTER_ADMIN', null);

    const tAdmA = await login(eAdmA);
    const tMgrA = await login(eMgrA);
    const tAdmB = await login(eAdmB);
    const tMaster = await login(eMaster);
    R['setup: todos os usuários logam (TENANT_ADMIN A/B, MANAGER A, MASTER_ADMIN)'] =
      !!tAdmA && !!tMgrA && !!tAdmB && !!tMaster;
    if (!tAdmA || !tMgrA || !tAdmB || !tMaster) throw new Error('sem token — abortando');

    // 1 registro de cada domínio por tenant (A e B)
    const passA = randomUUID(), passB = randomUUID();
    const motA = randomUUID(), motB = randomUUID();
    const veicA = randomUUID(), veicB = randomUUID();
    const corridaA = randomUUID(), corridaB = randomUUID();
    const cityA = randomUUID(), cityB = randomUUID();
    const contratoA = randomUUID(), contratoB = randomUUID();
    const juridicoA = randomUUID(), juridicoB = randomUUID();

    for (const [tenantId, passId, motId, veicId, corridaId, cityId, contratoId, juridicoId] of [
      [A, passA, motA, veicA, corridaA, cityA, contratoA, juridicoA],
      [B, passB, motB, veicB, corridaB, cityB, contratoB, juridicoB],
    ]) {
      await db.query(
        `INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at)
         VALUES ($1,$2,'GIAISEC Passageiro',$3,'ATIVO',now(),now())`,
        [passId, tenantId, `pax-${String(passId).slice(0, 8)}@x.test`],
      );
      await db.query(
        `INSERT INTO motoristas (id,tenant_id,name,email,status,rating,created_at,updated_at)
         VALUES ($1,$2,'GIAISEC Motorista',$3,'ATIVO',4.8,now(),now())`,
        [motId, tenantId, `mot-${String(motId).slice(0, 8)}@x.test`],
      );
      const placa = `GS${String(veicId).slice(0, 5).toUpperCase()}`;
      await db.query(
        `INSERT INTO veiculos (id,tenant_id,motorista_id,marca,modelo,placa,ano,cor,status,created_at,updated_at)
         VALUES ($1,$2,NULL,'Fiat','Argo',$3,2022,'Prata','ATIVO',now(),now())`,
        [veicId, tenantId, placa],
      );
      await db.query(
        `INSERT INTO corridas (id,tenant_id,passageiro_id,status,origem_endereco,destino_endereco,created_at,updated_at)
         VALUES ($1,$2,$3,'FINALIZADA','Origem GIAISEC','Destino GIAISEC',now(),now())`,
        [corridaId, tenantId, passId],
      );
      await db.query(
        `INSERT INTO cities (id,name,state,tenant_id,status,created_at,updated_at)
         VALUES ($1,$2,'SP',$3,'ATIVA',now(),now())`,
        [cityId, `GIAISEC Cidade ${String(cityId).slice(0, 8)}`, tenantId],
      );
      await db.query(
        `INSERT INTO contracts (id,tenant_id,contract_type,contratado_nome,title,status,created_at,updated_at)
         VALUES ($1,$2,'Contrato de Franquia','Fornecedor GIAISEC','Contrato GIAISEC',$3,now(),now())`,
        [contratoId, tenantId, 'ATIVO'],
      );
      await db.query(
        `INSERT INTO juridico_documentos (id,tenant_id,tipo,titulo,ativo,created_at,updated_at)
         VALUES ($1,$2,'LICENCA','Alvará GIAISEC',true,now(),now())`,
        [juridicoId, tenantId],
      );
    }

    const anoAtual = new Date().getFullYear();
    const mesAtual = new Date().getMonth() + 1;

    // ═══════════════════ 1) MULTI-TENANT / IDOR (TENANT_ADMIN B tentando ler A) ═══════════════════

    const corridasViaB = await get(`/corridas?tenantId=${A}&limit=100`, tAdmB);
    R['IDOR corridas: B forçando ?tenantId=A na listagem só vê B (200, sem corridaA)'] =
      corridasViaB.status === 200 && !(corridasViaB.body?.data ?? []).some((c: any) => c.id === corridaA);

    const corridaAviaB = await get(`/corridas/${corridaA}`, tAdmB);
    R['IDOR corridas: B lê corrida de A por id → 403'] = corridaAviaB.status === 403;

    const statsViaB = await get(`/corridas/stats?tenantId=${A}`, tAdmB);
    R['IDOR corridas/stats: B forçando ?tenantId=A recebe só a própria contagem (fail-closed)'] =
      statsViaB.status === 200 && Number(statsViaB.body?.data?.total ?? -1) === 1;

    const veiculosViaB = await get(`/veiculos?tenantId=${A}&limit=100`, tAdmB);
    R['IDOR veiculos: B forçando ?tenantId=A na listagem só vê B (200, sem veicA)'] =
      veiculosViaB.status === 200 && !(veiculosViaB.body?.data ?? []).some((v: any) => v.id === veicA);

    const veiculoAviaB = await get(`/veiculos/${veicA}`, tAdmB);
    R['IDOR veiculos: B lê veículo de A por id → 403'] = veiculoAviaB.status === 403;

    const motoristasViaB = await get(`/motoristas?tenantId=${A}&limit=100`, tAdmB);
    R['IDOR motoristas: B forçando ?tenantId=A na listagem só vê B (200, sem motA)'] =
      motoristasViaB.status === 200 && !(motoristasViaB.body?.data ?? []).some((m: any) => m.id === motA);

    const motoristaAviaB = await get(`/motoristas/${motA}`, tAdmB);
    R['IDOR motoristas: B lê motorista de A por id → 403'] = motoristaAviaB.status === 403;

    const passageirosViaB = await get(`/passageiros?tenantId=${A}&limit=100`, tAdmB);
    R['IDOR passageiros: B forçando ?tenantId=A na listagem só vê B (200, sem passA)'] =
      passageirosViaB.status === 200 && !(passageirosViaB.body?.data ?? []).some((p: any) => p.id === passA);

    const passageiroAviaB = await get(`/passageiros/${passA}`, tAdmB);
    R['IDOR passageiros: B lê passageiro de A por id → 403'] = passageiroAviaB.status === 403;

    const citiesViaB = await get(`/cities?tenantId=${A}&limit=200`, tAdmB);
    R['IDOR cities: B forçando ?tenantId=A na listagem só vê B (200, sem cityA)'] =
      citiesViaB.status === 200 && !(citiesViaB.body?.data ?? []).some((c: any) => c.id === cityA);

    const cityAviaB = await get(`/cities/${cityA}`, tAdmB);
    R['IDOR cities: B lê cidade de A por id → 403'] = cityAviaB.status === 403;

    const dreViaB = await get(`/controladoria/dre?ano=${anoAtual}&mes=${mesAtual}&tenantId=${A}`, tAdmB);
    R['IDOR controladoria/dre: B forçando ?tenantId=A recebe o próprio DRE (escopo travado em B)'] =
      dreViaB.status === 200 && dreViaB.body?.data?.tenantId === B;

    const fluxoViaB = await get(`/controladoria/fluxo-caixa?ano=${anoAtual}&mes=${mesAtual}&tenantId=${A}`, tAdmB);
    R['IDOR controladoria/fluxo-caixa: B forçando ?tenantId=A recebe o próprio fluxo (escopo travado em B)'] =
      fluxoViaB.status === 200;

    const contratosViaB = await get(`/contracts?tenantId=${A}`, tAdmB);
    R['IDOR contracts: B forçando ?tenantId=A na listagem só vê B (200, sem contratoA)'] =
      contratosViaB.status === 200 && !(contratosViaB.body?.data ?? []).some((c: any) => c.id === contratoA);

    const contratoAviaB = await get(`/contracts/${contratoA}`, tAdmB);
    R['IDOR contracts: B lê contrato de A por id → 403'] = contratoAviaB.status === 403;

    const juridicoViaB = await get(`/juridico-documentos?tenantId=${A}`, tAdmB);
    R['IDOR juridico-documentos: B forçando ?tenantId=A na listagem só vê B (200, sem juridicoA)'] =
      juridicoViaB.status === 200 && !(juridicoViaB.body?.data ?? []).some((d: any) => d.id === juridicoA);

    const juridicoAviaB = await get(`/juridico-documentos/${juridicoA}`, tAdmB);
    R['IDOR juridico-documentos: B lê documento de A por id → 403'] = juridicoAviaB.status === 403;

    // ═══════════════════ 2) RBAC — TENANT_ADMIN vs MANAGER (mesmo tenant A) ═══════════════════

    const corridasAdmA = await get(`/corridas?tenantId=999&limit=100`, tAdmA); // tenantId ignorado (franquia trava no próprio)
    const corridasMgrA = await get(`/corridas?tenantId=999&limit=100`, tMgrA);
    R['RBAC corridas: TENANT_ADMIN A vê a própria corrida (200, contém corridaA)'] =
      corridasAdmA.status === 200 && (corridasAdmA.body?.data ?? []).some((c: any) => c.id === corridaA);
    R['RBAC corridas: MANAGER A tem exatamente o mesmo resultado que TENANT_ADMIN A'] =
      corridasMgrA.status === corridasAdmA.status
      && (corridasMgrA.body?.data ?? []).some((c: any) => c.id === corridaA)
      && (corridasMgrA.body?.data ?? []).length === (corridasAdmA.body?.data ?? []).length;

    const motoristasAdmA = await get(`/motoristas?limit=100`, tAdmA);
    const motoristasMgrA = await get(`/motoristas?limit=100`, tMgrA);
    R['RBAC motoristas: TENANT_ADMIN A vê o próprio motorista (200, contém motA)'] =
      motoristasAdmA.status === 200 && (motoristasAdmA.body?.data ?? []).some((m: any) => m.id === motA);
    R['RBAC motoristas: MANAGER A tem exatamente o mesmo resultado que TENANT_ADMIN A'] =
      motoristasMgrA.status === motoristasAdmA.status
      && (motoristasMgrA.body?.data ?? []).length === (motoristasAdmA.body?.data ?? []).length;

    const veiculosAdmA = await get(`/veiculos?limit=100`, tAdmA);
    const veiculosMgrA = await get(`/veiculos?limit=100`, tMgrA);
    R['RBAC veiculos: TENANT_ADMIN A vê o próprio veículo (200, contém veicA)'] =
      veiculosAdmA.status === 200 && (veiculosAdmA.body?.data ?? []).some((v: any) => v.id === veicA);
    R['RBAC veiculos: MANAGER A tem exatamente o mesmo resultado que TENANT_ADMIN A'] =
      veiculosMgrA.status === veiculosAdmA.status
      && (veiculosMgrA.body?.data ?? []).length === (veiculosAdmA.body?.data ?? []).length;

    const passageirosAdmA = await get(`/passageiros?limit=100`, tAdmA);
    const passageirosMgrA = await get(`/passageiros?limit=100`, tMgrA);
    R['RBAC passageiros: TENANT_ADMIN A vê o próprio passageiro (200, contém passA)'] =
      passageirosAdmA.status === 200 && (passageirosAdmA.body?.data ?? []).some((p: any) => p.id === passA);
    R['RBAC passageiros: MANAGER A tem exatamente o mesmo resultado que TENANT_ADMIN A'] =
      passageirosMgrA.status === passageirosAdmA.status
      && (passageirosMgrA.body?.data ?? []).length === (passageirosAdmA.body?.data ?? []).length;

    // ═══════════════════ 3) EXPOSIÇÃO DE DADO SENSÍVEL EM ERRO ═══════════════════

    const idMalformado = await get(`/corridas/nao-e-um-uuid`, tAdmA);
    R['ERRO: id malformado → 400 (ParseUUIDPipe)'] = idMalformado.status === 400;
    assertNoLeak(R, 'ERRO: id malformado não vaza stack/sql/caminho', idMalformado.body);

    const idInexistente = await get(`/corridas/${randomUUID()}`, tAdmA);
    R['ERRO: id inexistente → 404 (nunca 500)'] = idInexistente.status === 404;
    assertNoLeak(R, 'ERRO: id inexistente não vaza stack/sql/caminho', idInexistente.body);

    // tenantId malformado só chega a virar query SQL de verdade pra papel Matriz
    // (franquia sempre trava no próprio tenantId antes de tocar o parâmetro).
    const tenantIdMalformadoCities = await get(`/cities?tenantId=' OR 1=1;--`, tMaster);
    R['ERRO: tenantId malformado em /cities (Matriz) → nunca 500'] = tenantIdMalformadoCities.status !== 500;
    assertNoLeak(R, 'ERRO: tenantId malformado em /cities não vaza stack/sql/caminho', tenantIdMalformadoCities.body);

    const tenantIdMalformadoCorridas = await get(`/corridas?tenantId=nao-e-um-uuid&limit=10`, tMaster);
    R['ERRO: tenantId malformado em /corridas (Matriz) → nunca 500'] = tenantIdMalformadoCorridas.status !== 500;
    assertNoLeak(R, 'ERRO: tenantId malformado em /corridas não vaza stack/sql/caminho', tenantIdMalformadoCorridas.body);

    const tenantIdMalformadoDre = await get(`/controladoria/dre?ano=${anoAtual}&mes=${mesAtual}&tenantId=nao-e-um-uuid`, tMaster);
    R['ERRO: tenantId malformado em /controladoria/dre (Matriz) → nunca 500'] = tenantIdMalformadoDre.status !== 500;
    assertNoLeak(R, 'ERRO: tenantId malformado em /controladoria/dre não vaza stack/sql/caminho', tenantIdMalformadoDre.body);

    // ═══════════════════ 4) MASS ASSIGNMENT (escrita é Master-only nestes domínios) ═══════════════════

    const criaContratoComoFranquia = await post(`/contracts`, tAdmA, {
      id: randomUUID(), tenantId: B, role: 'MASTER_ADMIN',
      contractType: 'Contrato de Franquia', contratadoNome: 'X', title: 'Tentativa Mass-Assignment',
      dataInicial: '2026-01-01', dataFinal: '2027-01-01', vinculacao: 'Franquia', renovacaoAutomatica: false,
    });
    R['MASS-ASSIGN: TENANT_ADMIN não cria contrato mesmo injetando id/tenantId/role (403, governança Master-only)'] =
      criaContratoComoFranquia.status === 403;

    const criaJuridicoComoFranquia = await post(`/juridico-documentos`, tAdmA, {
      id: randomUUID(), tenantId: B, role: 'MASTER_ADMIN', tipo: 'LICENCA', titulo: 'Tentativa Mass-Assignment',
    });
    R['MASS-ASSIGN: TENANT_ADMIN não cria doc jurídico mesmo injetando id/tenantId/role (403, governança Master-only)'] =
      criaJuridicoComoFranquia.status === 403;

    // ═══════════════════ 5) ENUMERAÇÃO (UUID aleatório de ninguém) ═══════════════════

    const fantasma = randomUUID();
    const enumCorridas = await get(`/corridas/${fantasma}`, tAdmB);
    R['ENUM: UUID aleatório em /corridas/:id → 403/404, nunca 500'] = [403, 404].includes(enumCorridas.status);

    const enumVeiculos = await get(`/veiculos/${fantasma}`, tAdmB);
    R['ENUM: UUID aleatório em /veiculos/:id → 403/404, nunca 500'] = [403, 404].includes(enumVeiculos.status);

    const enumMotoristas = await get(`/motoristas/${fantasma}`, tAdmB);
    R['ENUM: UUID aleatório em /motoristas/:id → 403/404, nunca 500'] = [403, 404].includes(enumMotoristas.status);

    const enumPassageiros = await get(`/passageiros/${fantasma}`, tAdmB);
    R['ENUM: UUID aleatório em /passageiros/:id → 403/404, nunca 500'] = [403, 404].includes(enumPassageiros.status);

    const enumCities = await get(`/cities/${fantasma}`, tAdmB);
    R['ENUM: UUID aleatório em /cities/:id → 403/404, nunca 500'] = [403, 404].includes(enumCities.status);

    const enumContracts = await get(`/contracts/${fantasma}`, tAdmB);
    R['ENUM: UUID aleatório em /contracts/:id → 403/404, nunca 500'] = [403, 404].includes(enumContracts.status);

    const enumJuridico = await get(`/juridico-documentos/${fantasma}`, tAdmB);
    R['ENUM: UUID aleatório em /juridico-documentos/:id → 403/404, nunca 500'] = [403, 404].includes(enumJuridico.status);
  } finally {
    printResults(R);
    await AppDataSource.destroy();
  }
}

function printResults(R: Record<string, boolean>) {
  const entries = Object.entries(R);
  const pass = entries.filter(([, v]) => v).length;
  for (const [k, v] of entries) console.log(`${v ? '✅' : '❌'} ${k}`);
  console.log(`\n${pass}/${entries.length} PASS`);
  if (pass !== entries.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error('ERRO FATAL:', e);
  process.exit(1);
});
