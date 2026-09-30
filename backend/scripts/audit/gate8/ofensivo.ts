/* eslint-disable no-console */
/**
 * GATE 8 — Corporativo (Multi-Empresa) · auditoria ofensiva + regras de negócio
 * + reconciliação com a Controladoria. API + Postgres reais.
 *
 *   NODE_ENV=test TS_NODE_TRANSPILE_ONLY=1 DB_HOST=localhost DB_PORT=5434 \
 *   DB_PASSWORD=... API=http://localhost:3001/api/v1 \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate8/ofensivo.ts
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import AppDataSource from '../../../src/database/typeorm.config';
import { randomUUID } from 'crypto';

const API = process.env.API || 'http://localhost:3001/api/v1';
const H = (t: string) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });
const j = async (r: Response) => ({ status: r.status, body: await r.json().catch(() => ({})) });
const get = (p: string, t: string) => fetch(`${API}${p}`, { headers: H(t) }).then(j);
const post = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'POST', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);
const patch = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'PATCH', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);
const del = (p: string, t: string) => fetch(`${API}${p}`, { method: 'DELETE', headers: H(t) }).then(j);

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};

  const A = randomUUID(), B = randomUUID(), C = randomUUID();
  const aAdm = randomUUID(), bAdm = randomUUID(), contadorId = randomUUID();
  const eA = `g8a-${A.slice(0, 8)}@x.test`, eB = `g8b-${B.slice(0, 8)}@x.test`, eC = `g8c-${contadorId.slice(0, 8)}@x.test`;
  const PW = 'G8Ofensivo!2026';

  const seedTenant = (id: string, nome: string, cidade: string) =>
    db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`, [id, nome, `g8-${id.slice(0, 8)}`, `${id.slice(0, 6)}@x.test`, cidade]);
  const seedUser = async (id: string, email: string, role: string, tid: string | null) => {
    const h = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'G8',$3,$4,$5,'ATIVO',false,now(),now())`, [id, tid, email, h, role]);
  };
  const login = async (email: string) => {
    const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) });
    return (await r.json() as any)?.data?.access_token as string | undefined;
  };
  // helpers de cenário
  const criarEmpresa = (t: string, tk: string, extra: Record<string, unknown> = {}) =>
    post(`/corporate/${t}/companies`, tk, { razaoSocial: 'Acme LTDA', nomeFantasia: 'Acme', cnpj: '11222333000181', ...extra });
  const criarContrato = (t: string, tk: string, empresaId: string, extra: Record<string, unknown> = {}) =>
    post(`/corporate/${t}/contracts`, tk, { empresaId, numero: 'CT-1', dataInicial: '2026-01-01', dataFinal: '2026-12-31', status: 'ATIVO', ...extra });
  const criarFunc = (t: string, tk: string, empresaId: string, extra: Record<string, unknown> = {}) =>
    post(`/corporate/${t}/employees`, tk, { empresaId, nome: 'Fulano', cpf: '39053344705', status: 'ATIVO', ...extra });
  const criarCorrida = (t: string, tk: string, empresaId: string, funcionarioId: string, extra: Record<string, unknown> = {}) =>
    post(`/corporate/${t}/rides`, tk, { empresaId, funcionarioId, data: '2026-07-08T10:00:00', origem: 'A', destino: 'B', valor: 50, ...extra });

  try {
    await seedTenant(A, 'TechDriver Catanduva', 'G8-Catanduva');
    await seedTenant(B, 'TechDriver Florianopolis', 'G8-Floripa');
    await seedTenant(C, 'TechDriver Campinas', 'G8-Campinas');
    await seedUser(aAdm, eA, 'TENANT_ADMIN', A);
    await seedUser(bAdm, eB, 'TENANT_ADMIN', B);
    await seedUser(contadorId, eC, 'CONTADOR', null);
    const tA = await login(eA), tB = await login(eB), tC = await login(eC);
    R['setup: admins A/B + CONTADOR logam'] = !!tA && !!tB && !!tC;
    if (!tA || !tB || !tC) throw new Error('sem token');

    // ── cenário base em A ──────────────────────────────────────────────
    const emp = await criarEmpresa(A, tA);
    const empA = emp.body?.data?.id;
    R['setup: empresa criada em A'] = emp.status === 201 && !!empA;
    const ct = await criarContrato(A, tA, empA);
    R['setup: contrato ATIVO criado em A'] = ct.status === 201;
    const fn = await criarFunc(A, tA, empA);
    const funcA = fn.body?.data?.id;
    R['setup: funcionário criado em A'] = fn.status === 201 && !!funcA;

    // ─────────────────────── MULTI-TENANT ───────────────────────────────
    // §GET — franquia B não vê nada de A (fail-closed) mesmo forçando ?tenantId=A
    const gB = await get(`/corporate/companies?tenantId=${A}`, tB);
    R['MT: GET companies de B com ?tenantId=A → só as de B (vazio), não vaza A'] =
      gB.status === 200 && !(gB.body?.data ?? []).some((c: any) => c.id === empA);
    // §POST — B não cria empresa no tenant A
    const pB = await criarEmpresa(A, tB, { cnpj: '99887766000155' });
    R['MT: POST /corporate/A/companies com token de B → 403'] = pB.status === 403;
    // §PATCH — B não edita empresa de A (IDOR)
    const uB = await patch(`/corporate/companies/${empA}`, tB, { nomeFantasia: 'HACKED' });
    // RLS Fase C (2026-09-30): a empresa de A não EXISTE para o contexto de B —
    // a negação passa de 403 para 404; o isolamento é conferido no banco abaixo.
    R[`MT/IDOR: PATCH empresa de A com token de B → negado (${uB.status})`] = uB.status === 403 || uB.status === 404;
    // §DELETE — B não apaga empresa de A
    const dB = await del(`/corporate/companies/${empA}`, tB);
    R[`MT/IDOR: DELETE empresa de A com token de B → negado (${dB.status})`] = dB.status === 403 || dB.status === 404;
    const [empDepois] = await db.query(`SELECT nome_fantasia FROM corporate_companies WHERE id = $1`, [empA]);
    R['MT/IDOR: no banco, a empresa de A segue existindo e intacta após PATCH/DELETE de B'] = !!empDepois && empDepois.nome_fantasia !== 'HACKED';
    // §contrato/funcionário/corrida/fatura de A invisíveis a B
    const listasB = await Promise.all(['contracts', 'employees', 'rides', 'invoices', 'cost-centers', 'ride-requests'].map((x) => get(`/corporate/${x}?tenantId=${A}`, tB)));
    R['MT: nenhuma listagem de B vaza recurso de A'] = listasB.every((l) => l.status === 200 && !JSON.stringify(l.body?.data ?? []).includes(empA));

    // ─────────────────────── MASS ASSIGNMENT ────────────────────────────
    const injTenant = await criarEmpresa(A, tA, { cnpj: '10101010000110', tenantId: B });
    R['MASS: criar empresa com tenantId no corpo → 400 (forbidNonWhitelisted)'] = injTenant.status === 400;
    const injStatus = await post(`/corporate/${A}/invoices`, tA, { empresaId: empA, periodoInicio: '2026-07-01', periodoFim: '2026-07-31', status: 'PAGA', numero: 'FORJADO' });
    R['MASS: criar fatura com status/numero forjados → 400'] = injStatus.status === 400;

    // ─────────────────────── RBAC — CONTADOR fora ───────────────────────
    const cGet = await get('/corporate/companies', tC);
    const cPost = await criarEmpresa(A, tC, { cnpj: '20202020000120' });
    R['RBAC: CONTADOR barrado em GET e POST /corporate/* (403)'] = cGet.status === 403 && cPost.status === 403;

    // ─────────────────────── APPROVAL BYPASS ────────────────────────────
    const sol = await post(`/corporate/${A}/ride-requests`, tA, { empresaId: empA, funcionarioId: funcA, tipo: 'INDIVIDUAL', origem: 'X', destino: 'Y', dataHora: '2026-07-08T10:00:00' });
    const solId = sol.body?.data?.id;
    R['setup: solicitação PENDENTE criada'] = sol.status === 201 && sol.body?.data?.status === 'PENDENTE';
    const pulaAprov = await patch(`/corporate/ride-requests/${solId}/status`, tA, { status: 'CONVERTIDA' });
    R['APPROVAL: PENDENTE → CONVERTIDA direto (pula aprovação) → 422'] = pulaAprov.status === 422;
    const lixo = await patch(`/corporate/ride-requests/${solId}/status`, tA, { status: 'BANANA' });
    R['APPROVAL: status inválido "BANANA" → 400'] = lixo.status === 400;
    await patch(`/corporate/ride-requests/${solId}/status`, tA, { status: 'APROVADA' });
    const aprovDup = await patch(`/corporate/ride-requests/${solId}/status`, tA, { status: 'APROVADA' });
    R['APPROVAL: aprovar duas vezes → 409'] = aprovDup.status === 409;
    const conv1 = await patch(`/corporate/ride-requests/${solId}/status`, tA, { status: 'CONVERTIDA' });
    const conv2 = await patch(`/corporate/ride-requests/${solId}/status`, tA, { status: 'CONVERTIDA' });
    R['APPROVAL: APROVADA → CONVERTIDA ok; 2ª conversão → 409'] = conv1.status === 200 && conv2.status === 409;
    const [{ c: corridasDaSol }] = await db.query(`SELECT count(*)::int c FROM corporate_rides WHERE request_id = $1`, [solId]);
    R['APPROVAL: a solicitação gerou EXATAMENTE 1 corrida'] = corridasDaSol === 1;
    // alteração retroativa
    const retro = await patch(`/corporate/ride-requests/${solId}/status`, tA, { status: 'PENDENTE' });
    R['APPROVAL: CONVERTIDA → PENDENTE (retroativo) → 422'] = retro.status === 422;

    // ─────────────────────── REGRAS DE NEGÓCIO (corrida) ────────────────
    // empresa sem contrato ativo
    const empSemCt = (await criarEmpresa(A, tA, { cnpj: '30303030000130' })).body?.data?.id;
    const fnSemCt = (await criarFunc(A, tA, empSemCt, { cpf: '11144477735' })).body?.data?.id;
    const semContrato = await criarCorrida(A, tA, empSemCt, fnSemCt);
    R['REGRA: corrida em empresa SEM contrato ativo → 422'] = semContrato.status === 422;
    // §funcionário de empresa A usando empresa diferente
    const empOutra = (await criarEmpresa(A, tA, { cnpj: '40404040000140' })).body?.data?.id;
    await criarContrato(A, tA, empOutra, { numero: 'CT-2' });
    const funcCruzado = await criarCorrida(A, tA, empOutra, funcA); // funcA é da empA
    R['REGRA: funcionário de outra empresa → 422'] = funcCruzado.status === 422;
    // §empresa INATIVA
    await patch(`/corporate/companies/${empA}`, tA, { status: 'INATIVA' });
    const empInativa = await criarCorrida(A, tA, empA, funcA);
    R['REGRA: corrida em empresa INATIVA → 422'] = empInativa.status === 422;
    await patch(`/corporate/companies/${empA}`, tA, { status: 'ATIVA' });
    // §funcionário DESLIGADO
    await patch(`/corporate/employees/${funcA}`, tA, { status: 'INATIVO' });
    const funcDeslig = await criarCorrida(A, tA, empA, funcA);
    R['REGRA: corrida com funcionário DESLIGADO → 422'] = funcDeslig.status === 422;
    await patch(`/corporate/employees/${funcA}`, tA, { status: 'ATIVO' });
    // §política: horário / dia / categoria / limites
    await patch(`/corporate/usage-rules/${empA}`, tA, {
      tenantId: A,
      permissoes: { urbanas: true, black: false },
      restricoes: { horarioInicio: '08:00', horarioFim: '18:00', diasSemana: [1, 2, 3, 4, 5], limiteFinanceiroMensal: 300 },
    });
    const foraHorario = await criarCorrida(A, tA, empA, funcA, { data: '2026-07-08T23:30:00' });
    R['REGRA: corrida fora do horário permitido → 422'] = foraHorario.status === 422;
    const diaBloq = await criarCorrida(A, tA, empA, funcA, { data: '2026-07-11T10:00:00' }); // 2026-07-11 = sábado
    R['REGRA: corrida em dia bloqueado (sábado) → 422'] = diaBloq.status === 422;
    const catProib = await criarCorrida(A, tA, empA, funcA, { data: '2026-07-08T10:00:00', categoria: 'black' });
    R['REGRA: corrida em categoria proibida (black) → 422'] = catProib.status === 422;
    // limite financeiro mensal da empresa = 300; funcionário sem limites próprios
    const ok1 = await criarCorrida(A, tA, empA, funcA, { data: '2026-07-08T10:00:00', valor: 200 });
    const estoura = await criarCorrida(A, tA, empA, funcA, { data: '2026-07-09T10:00:00', valor: 200 });
    R['REGRA: 1ª corrida (R$200 ≤ teto 300) passa; 2ª (total 400 > 300) → 422'] = ok1.status === 201 && estoura.status === 422;
    // limites do funcionário
    await patch(`/corporate/employees/${funcA}`, tA, { limiteQtdCorridas: 1, limiteValorDiario: 60 });
    const qtdEstoura = await criarCorrida(A, tA, empA, funcA, { data: '2026-07-10T10:00:00', valor: 10 });
    R['REGRA: limite de QUANTIDADE do funcionário estoura → 422'] = qtdEstoura.status === 422;

    // ─────────────────────── BILLING MANIPULATION ──────────────────────
    // solta os limites e cria 2 corridas CONCLUÍDAS reais no período
    await patch(`/corporate/usage-rules/${empA}`, tA, { tenantId: A, permissoes: { urbanas: true }, restricoes: { horarioInicio: '00:00', horarioFim: '23:59', diasSemana: [0, 1, 2, 3, 4, 5, 6], limiteFinanceiroMensal: 0 } });
    await patch(`/corporate/employees/${funcA}`, tA, { limiteQtdCorridas: 0, limiteValorDiario: 0, limiteValorMensal: 0 });
    const r1 = (await criarCorrida(A, tA, empA, funcA, { data: '2026-07-15T10:00:00', valor: 120.50 })).body?.data?.id;
    const r2 = (await criarCorrida(A, tA, empA, funcA, { data: '2026-07-16T10:00:00', valor: 79.50 })).body?.data?.id;
    for (const id of [r1, r2]) { await patch(`/corporate/rides/${id}/status`, tA, { status: 'EM_ANDAMENTO' }); await patch(`/corporate/rides/${id}/status`, tA, { status: 'CONCLUIDA' }); }
    // §billing manipulation A — o cliente NÃO consegue mandar `valor`
    const fatComValor = await post(`/corporate/${A}/invoices`, tA, { empresaId: empA, periodoInicio: '2026-07-01', periodoFim: '2026-07-31', valor: 999999 });
    R['BILLING: enviar `valor` no corpo da fatura → 400 (campo não aceito)'] = fatComValor.status === 400;
    // §billing manipulation B — o valor é DERIVADO das corridas concluídas
    const fat = await post(`/corporate/${A}/invoices`, tA, { empresaId: empA, periodoInicio: '2026-07-01', periodoFim: '2026-07-31' });
    const fatId = fat.body?.data?.id;
    R['BILLING: valor da fatura DERIVADO das corridas concluídas (200,00)'] =
      fat.status === 201 && Math.abs(Number(fat.body?.data?.valor) - 200) < 0.01;
    // fatura duplicada mesmo período
    const fatDup = await post(`/corporate/${A}/invoices`, tA, { empresaId: empA, periodoInicio: '2026-07-01', periodoFim: '2026-07-31' });
    R['BILLING: 2ª fatura para o mesmo (empresa, período) → 409'] = fatDup.status === 409;
    // corridas já faturadas não entram em nova fatura de período sobreposto
    const [{ inv }] = await db.query(`SELECT count(*)::int inv FROM corporate_rides WHERE id IN ($1,$2) AND invoice_id = $3`, [r1, r2, fatId]);
    R['BILLING: as 2 corridas ficaram vinculadas à fatura (invoice_id)'] = inv === 2;

    // ─────────────────────── RECONCILIAÇÃO CONTROLADORIA ────────────────
    const pagou = await patch(`/corporate/invoices/${fatId}/status`, tA, { status: 'EMITIDA' });
    const pagou2 = await patch(`/corporate/invoices/${fatId}/status`, tA, { status: 'PAGA' });
    R['RECON: fatura ABERTA→EMITIDA→PAGA ok'] = pagou.status === 200 && pagou2.status === 200;
    const [lanc] = await db.query(
      `SELECT valor, tipo, categoria FROM controladoria_lancamentos WHERE tenant_id=$1 AND categoria='Convênio Corporativo'`, [A]);
    R['RECON: fatura PAGA gerou 1 lançamento RECEITA na Controladoria com o mesmo valor'] =
      !!lanc && lanc.tipo === 'RECEITA' && Math.abs(Number(lanc.valor) - 200) < 0.01;
    // cancelar a fatura paga → remove o lançamento e devolve as corridas
    await patch(`/corporate/invoices/${fatId}/status`, tA, { status: 'CANCELADA' });
    const [{ ln }] = await db.query(`SELECT count(*)::int ln FROM controladoria_lancamentos WHERE tenant_id=$1 AND categoria='Convênio Corporativo'`, [A]);
    const [{ freed }] = await db.query(`SELECT count(*)::int freed FROM corporate_rides WHERE id IN ($1,$2) AND invoice_id IS NULL`, [r1, r2]);
    R['RECON: cancelar fatura PAGA remove o lançamento e libera as corridas'] = ln === 0 && freed === 2;

    // ─────────────────────── DELETE COM DEPENDÊNCIAS ───────────────────
    const delDep = await del(`/corporate/companies/${empA}`, tA);
    R['DEP: DELETE empresa com contratos/funcionários/corridas → 409'] = delDep.status === 409;

    // ─────────────────────── CNPJ DUPLICADO ───────────────────────────
    const dup = await criarEmpresa(A, tA, { cnpj: '11.222.333/0001-81' }); // mesmo CNPJ da 1ª, formatado
    R['DUP: 2ª empresa com o mesmo CNPJ na mesma franquia → 409'] = dup.status === 409;
    const dupOutroTenant = await criarEmpresa(B, tB, { cnpj: '11222333000181' });
    R['DUP: mesmo CNPJ em OUTRA franquia é permitido (201)'] = dupOutroTenant.status === 201;

    console.log(`\n${'═'.repeat(84)}\n  GATE 8 · CORPORATIVO (MULTI-EMPRESA) — AUDITORIA OFENSIVA + REGRAS + RECONCILIAÇÃO\n${'═'.repeat(84)}`);
    let all = true;
    for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
    console.log('═'.repeat(84));
    console.log(`  ${all ? '🟢 SEM VAZAMENTO · SEM BYPASS · FATURA DERIVADA · RECONCILIA COM A CONTROLADORIA' : '❌ FALHA'}`);
    process.exitCode = all ? 0 : 1;
  } finally {
    for (const t of [A, B, C]) {
      for (const tbl of ['corporate_invoices', 'corporate_rides', 'corporate_ride_requests', 'corporate_usage_rules', 'corporate_employees', 'corporate_cost_centers', 'corporate_contracts', 'corporate_companies', 'controladoria_lancamentos', 'audit_logs']) {
        await db.query(`DELETE FROM ${tbl} WHERE tenant_id = $1`, [t]).catch(() => {});
      }
    }
    await db.query(`DELETE FROM users WHERE id IN ($1,$2,$3)`, [aAdm, bAdm, contadorId]).catch(() => {});
    for (const t of [A, B, C]) await db.query(`DELETE FROM tenants WHERE id = $1`, [t]).catch(() => {});
    console.log('[cleanup] cenário Gate 8 removido.');
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
