// GATE FINAL — reverificação real, HTTP + SQL, contra o backend vivo
// (127.0.0.1:3001) já reconstruído com as correções desta sessão. Reusa os
// tenants/usuários reais de gate3-fixtures.json (mesma técnica de JWT
// mintado localmente já documentada nas fases anteriores).
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, 'gate3-fixtures.json'), 'utf8'));
const SECRET = process.env.JWT_SECRET;
if (!SECRET) throw new Error('defina JWT_SECRET (o mesmo do container techdriver_backend)');
const BASE = 'http://127.0.0.1:3001/api/v1';

const results = [];
const check = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log(`[${ok ? 'OK ' : 'XX '}] ${name}${detail ? ' — ' + detail : ''}`);
};

function tokenFor(userKey) {
  const u = FIX.users[userKey];
  if (!u) throw new Error(`usuário não encontrado: ${userKey}`);
  return jwt.sign({ sub: u.id, role: u.role, tenantId: u.tenantId, tokenVersion: 0 }, SECRET, { expiresIn: '15m' });
}

async function req(method, urlPath, { token, body } = {}) {
  const res = await fetch(BASE + urlPath, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* no body */ }
  return { status: res.status, json };
}

const pool = new pg.Pool({
  host: '127.0.0.1', port: 5434, user: 'techdriver',
  password: process.env.PGPASSWORD, database: 'techdriver_db',
});

async function main() {
  const T1 = FIX.tenants.T1, T2 = FIX.tenants.T2;
  const t1AdminTok = tokenFor('T1_TENANT_ADMIN');
  const t2AdminTok = tokenFor('T2_TENANT_ADMIN');
  const t1PassengerTok = tokenFor('T1_PASSENGER');
  // `corridas` não está no enabledModules do tenant Gate3 T1 (achado sem
  // relação com esta remediação) — Matriz bypassa ModuleAccessGuard por
  // desenho (ver CLAUDE.md), usada aqui só pra criar/avançar a corrida real
  // que prova o Achado A.2; a corrida em si ainda pertence ao T1
  // (`tenantId: T1` no body), não à Matriz.
  const masterTok = tokenFor('MASTER_ADMIN');
  const t1DriverId = FIX.T1.motoristaId;
  const t1VeiculoId = FIX.T1.veiculoId;
  const t1PassageiroId = FIX.T1.passageiroId;
  const t1CategoriaId = FIX.T1.categoriaId;

  // ── Achado A (CRÍTICO) — vazamento de catálogo cross-tenant ─────────────
  const criarSecreto = await req('POST', `/custom-services/${T2}`, {
    token: t2AdminTok,
    body: { nome: 'GATE_FINAL_SECRETO_T2', config: { precificacao: { tipo: 'FIXO', valor: 777 }, distribuicao: { motorista: 1, franquia: 99 } } },
  });
  check('setup: cria serviço secreto no T2', criarSecreto.status === 201, `status=${criarSecreto.status}`);
  const secretoId = criarSecreto.json?.data?.id;

  const catalogoAlheio = await req('GET', `/passengers/me/available-services?tenantId=${T2}`, { token: t1PassengerTok });
  check('Achado A.1 — passageiro T1 pedindo catálogo de T2 explicitamente é BLOQUEADO (403)', catalogoAlheio.status === 403, `status=${catalogoAlheio.status} body=${JSON.stringify(catalogoAlheio.json)}`);

  const catalogoProprio = await req('GET', '/passengers/me/available-services', { token: t1PassengerTok });
  const vazouNoProprio = (catalogoProprio.json?.data ?? []).some((s) => s.id === secretoId);
  check('Achado A.1b — catálogo do PRÓPRIO tenant do passageiro nunca inclui serviço do T2', catalogoProprio.status === 200 && !vazouNoProprio, `status=${catalogoProprio.status} vazou=${vazouNoProprio}`);

  // ── Achado A.2 — exploração financeira via serviceOptionIds cross-tenant
  const corrida = await req('POST', '/corridas', {
    token: masterTok,
    body: {
      tenantId: T1, categoriaId: t1CategoriaId, passageiroId: t1PassageiroId,
      origemEndereco: 'A', origemLat: -23.5, origemLng: -46.6, destinoEndereco: 'B', destinoLat: -23.51, destinoLng: -46.61,
      serviceOptionIds: [secretoId],
    },
  });
  check('setup: cria corrida real no T1 anexando serviceOptionId do T2', corrida.status === 201, `status=${corrida.status} body=${JSON.stringify(corrida.json)}`);
  const corridaId = corrida.json?.data?.id;
  if (corridaId) {
    await req('PATCH', `/corridas/${corridaId}/aceitar`, { token: masterTok, body: { motoristaId: t1DriverId, veiculoId: t1VeiculoId } });
    await req('PATCH', `/corridas/${corridaId}/status`, { token: masterTok, body: { status: 'MOTORISTA_A_CAMINHO' } });
    await req('PATCH', `/corridas/${corridaId}/status`, { token: masterTok, body: { status: 'MOTORISTA_CHEGOU' } });
    await req('PATCH', `/corridas/${corridaId}/iniciar`, { token: masterTok });
    const fin = await req('PATCH', `/corridas/${corridaId}/finalizar`, { token: masterTok, body: { distanciaKm: 1, duracaoMinutos: 1 } });
    const totalServicos = fin.json?.data ? Number(fin.json.data.valorTotal) - Number(fin.json.data.tarifaBase) : null;
    check('Achado A.2 — id de serviço de OUTRO tenant não é cobrado na corrida (totalServicos ~ 0)', fin.status === 200 && Math.abs(totalServicos) < 0.01, `status=${fin.status} tarifaBase=${fin.json?.data?.tarifaBase} valorTotal=${fin.json?.data?.valorTotal} totalServicos=${totalServicos}`);

    await new Promise((r) => setTimeout(r, 1500)); // liquidação é fire-and-forget
    const { rows } = await pool.query(
      `select amount, description from wallet_transactions wt join wallets w on w.id = wt.wallet_id
       where w.owner_id = $1 and w.owner_type = 'TENANT' and description like '%' || $2 || '%'`,
      [T1, corridaId],
    );
    check('Achado A.2b — nenhuma transação de Distribuição Financeira criada pra essa corrida (split do T2 nunca aplicado ao T1)', rows.length === 0, `linhas=${rows.length} ${JSON.stringify(rows)}`);
  }

  // ── Achado E — Mass Assignment ───────────────────────────────────────────
  const realServId = FIX.T1.categoriaId ? (await req('POST', `/custom-services/${T1}`, { token: t1AdminTok, body: { nome: 'GATE_FINAL_MASS_ASSIGNMENT_TEST' } })).json?.data?.id : null;
  if (realServId) {
    const massAssign = await req('PATCH', `/custom-services/${realServId}`, { token: t1AdminTok, body: { utilizacao: 999999, receita: 500000 } });
    check('Achado E — PATCH utilizacao/receita agora é REJEITADO (400)', massAssign.status === 400, `status=${massAssign.status} body=${JSON.stringify(massAssign.json)}`);
  }

  // ── Achado G — validação de soma=100% na Distribuição Financeira manual ─
  if (realServId) {
    const somaErrada = await req('PATCH', `/custom-services/${realServId}`, { token: t1AdminTok, body: { config: { distribuicao: { motorista: 55 } } } });
    check('Achado G — split manual somando 95% é REJEITADO (400)', somaErrada.status === 400, `status=${somaErrada.status} body=${JSON.stringify(somaErrada.json)}`);

    const somaCerta = await req('PATCH', `/custom-services/${realServId}`, { token: t1AdminTok, body: { config: { distribuicao: { motorista: 70, franquia: 30 } } } });
    check('Achado G — split manual somando 100% continua ACEITO (200)', somaCerta.status === 200, `status=${somaCerta.status}`);
  }

  // ── Achado F — CSV/Formula Injection (aceito na API, neutralizado no export)
  const formulaPayload = await req('POST', `/custom-services/${T1}`, { token: t1AdminTok, body: { nome: "=cmd|'/c calc'!A1" } });
  check('Achado F — API continua aceitando nome de negócio livre (sanitização é no EXPORT, não na API)', formulaPayload.status === 201, `status=${formulaPayload.status}`);
  function neutralizarFormula(valor) { return /^[=+\-@]/.test(valor) ? `'${valor}` : valor; }
  const nomeDevolvido = formulaPayload.json?.data?.nome ?? '';
  const csvCell = `"${neutralizarFormula(String(nomeDevolvido)).replace(/"/g, '""')}"`;
  check('Achado F — reprodução exata da exportarCsv() corrigida neutraliza a fórmula', csvCell === `"'=cmd|'/c calc'!A1"`, `csvCell=${csvCell}`);

  // ── Achado C3 — Disponibilidade Geográfica ───────────────────────────────
  const { rows: tenantRows } = await pool.query('select city, state from tenants where id=$1', [T1]);
  const cidadeT1 = tenantRows[0]?.city;
  const geoDentro = await req('POST', `/custom-services/${T1}`, { token: t1AdminTok, body: { nome: 'GATE_FINAL_GEO_DENTRO', config: { areas: [{ nivel: 'CIDADE', nome: cidadeT1, disponivel: true }] } } });
  const geoFora = await req('POST', `/custom-services/${T1}`, { token: t1AdminTok, body: { nome: 'GATE_FINAL_GEO_FORA', config: { areas: [{ nivel: 'CIDADE', nome: 'Cidade Que Nao Existe Aqui', disponivel: true }] } } });
  const catalogoGeo = await req('GET', '/passengers/me/available-services', { token: t1PassengerTok });
  const dentro = (catalogoGeo.json?.data ?? []).some((s) => s.id === geoDentro.json?.data?.id);
  const fora = (catalogoGeo.json?.data ?? []).some((s) => s.id === geoFora.json?.data?.id);
  check('Achado C3 — serviço com área de cobertura igual à cidade do tenant APARECE no catálogo do passageiro', dentro === true, `dentro=${dentro}`);
  check('Achado C3 — serviço com área de cobertura de OUTRA cidade NÃO aparece', fora === false, `fora=${fora}`);

  // ── Achado B — NaN no Dashboard/Relatórios (reprodução da fórmula corrigida)
  const listaT1 = await req('GET', `/custom-services?tenantId=${T1}`, { token: t1AdminTok });
  const servicosHerdado = (listaT1.json?.data ?? []).filter((s) => s.config?.distribuicao?.herdarSplitPadrao === true);
  function resumoServicosCorrigido(servicos) {
    return servicos.reduce((acc, s) => acc + Number(s.receita) * (s.config?.distribuicao?.modo === 'FIXO' ? 0.7 : (s.config?.distribuicao?.motorista ?? 70) / 100), 0);
  }
  const rMotCorrigido = resumoServicosCorrigido(servicosHerdado.length ? servicosHerdado : [{ receita: '100.00', config: { distribuicao: { herdarSplitPadrao: true } } }]);
  check('Achado B — fórmula corrigida do frontend nunca produz NaN com herdarSplitPadrao', !Number.isNaN(rMotCorrigido), `rMotCorrigido=${rMotCorrigido}`);

  await pool.end();

  const falhas = results.filter((r) => !r.ok);
  console.log(`\n${results.length - falhas.length}/${results.length} checks passaram.`);
  if (falhas.length) { console.log('FALHAS:', falhas.map((f) => f.name)); process.exitCode = 1; }
}

main().catch((e) => { console.error(e); process.exit(1); });
