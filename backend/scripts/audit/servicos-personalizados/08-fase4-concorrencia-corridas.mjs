// Missão Enterprise Gold Final — Fase 4 (Concorrência real). N corridas
// SIMULTÂNEAS anexando um Serviço Personalizado real (R$7 FIXO), contra o
// backend/Postgres vivos. Cada tier usa uma fatia DISJUNTA de passageiros
// reais (bulk-inseridos só pra este teste — ver 08b-cleanup) pra nunca
// esbarrar no lock TD-M16 (1 corrida ativa por passageiro) entre requisições
// do MESMO tier — a concorrência real que queremos medir é a do motor de
// despacho/pricing/carteira/auditoria, não a serialização OBVIA de dois
// pedidos do mesmo passageiro.
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, 'gate3-fixtures.json'), 'utf8'));
const SECRET = process.env.JWT_SECRET;
if (!SECRET) throw new Error('defina JWT_SECRET');
const BASE = 'http://127.0.0.1:3001/api/v1';
const T1 = FIX.tenants.T1;
const CATEGORIA = FIX.T1.categoriaId;
const SERVICO_ID = process.env.SERVICO_ID;
if (!SERVICO_ID) throw new Error('defina SERVICO_ID (id do custom-service criado pro teste)');
const VALOR_SERVICO = 7;

const pool = new pg.Pool({ host: '127.0.0.1', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });

// Missão Enterprise Gold Final (Fase 4) — descoberta real no caminho: usar
// UM ÚNICO usuário (ex.: MASTER_ADMIN) autenticando TODAS as requisições
// concorrentes faz todas caírem no MESMO balde do PerUserThrottlerGuard
// (POST /corridas: 20 req/60s POR USUÁRIO — proteção real e intencional
// contra abuso, ver per-user-throttler.guard.ts). Isso não é o bug do
// produto — é o harness testando errado. Corrigido: cada passageiro de
// carga ganhou um User real (role PASSENGER) vinculado via passageiros
// .user_id (ver link_users_passageiros.sql), e cada requisição concorrente
// autentica como um usuário DIFERENTE — exatamente como N passageiros reais
// do app mobile fariam, cada um com seu próprio orçamento de rate limit.
function passengerTok(userId, tenantId) {
  return jwt.sign({ sub: userId, role: 'PASSENGER', tenantId, tokenVersion: 0 }, SECRET, { expiresIn: '2h' });
}

async function criarCorrida(token, passageiroId) {
  const t0 = performance.now();
  try {
    const res = await fetch(`${BASE}/corridas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        tenantId: T1, passageiroId, categoriaId: CATEGORIA, serviceOptionIds: [SERVICO_ID],
        origemEndereco: 'Origem Carga', origemLat: -23.5, origemLng: -46.6,
        destinoEndereco: 'Destino Carga', destinoLat: -23.51, destinoLng: -46.61,
        pagamentoMetodo: 'DINHEIRO',
      }),
    });
    const dt = performance.now() - t0;
    let json = null;
    try { json = await res.json(); } catch { /* */ }
    return { status: res.status, id: json?.data?.id ?? null, dt, error: res.status >= 400 ? json?.message : null };
  } catch (err) {
    return { status: 0, id: null, dt: performance.now() - t0, error: String(err) };
  }
}

// Pool de concorrência limitada — dispara até `limit` requisições em voo ao
// mesmo tempo; assim que uma resolve, a próxima da fila entra. Gera
// contenção REAL no backend/Postgres sem esgotar sockets/heap do próprio
// harness Node (o que seria um auto-DoS do teste, não do sistema testado).
async function executarComConcorrenciaLimitada(tasks, limit) {
  const resultados = new Array(tasks.length);
  let proximo = 0;
  async function worker() {
    while (proximo < tasks.length) {
      const i = proximo++;
      resultados[i] = await tasks[i]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return resultados;
}

function percentis(tempos) {
  const t = [...tempos].sort((a, b) => a - b);
  const p = (q) => t[Math.min(t.length - 1, Math.floor((q / 100) * t.length))];
  return { min: t[0], p50: p(50), p95: p(95), p99: p(99), max: t[t.length - 1] };
}

async function proximaFatiaDePassageiros(offset, n) {
  // ORDER BY id (não created_at) — os 8000 registros de carga nasceram no
  // MESMO INSERT ... SELECT generate_series, então `created_at` é IDÊNTICO
  // pros 8000 (um único now() por statement). ORDER BY sobre uma coluna com
  // empate total não garante ordem estável entre chamadas — LIMIT/OFFSET
  // sobre `created_at` devolvia fatias que SE SOBREPUNHAM entre tiers,
  // reusando o mesmo passageiro (TD-M16: 1 corrida ativa por vez) e gerando
  // uma onda de 409 mascarada de "sucesso baixo" na 1ª tentativa deste
  // script. `id` (uuid) é sempre único — pagina de verdade.
  const { rows } = await pool.query(
    `select id, user_id from passageiros where tenant_id=$1 and name like 'Passageiro Carga %' and user_id is not null order by id asc limit $2 offset $3`,
    [T1, n, offset],
  );
  return rows;
}

async function rodarTier(N, offsetPassageiros, concorrenciaMax) {
  const passageiros = await proximaFatiaDePassageiros(offsetPassageiros, N);
  if (passageiros.length < N) throw new Error(`passageiros insuficientes pro tier N=${N}: precisava ${N}, achou ${passageiros.length}`);
  const tasks = passageiros.map((p) => () => criarCorrida(passengerTok(p.user_id, T1), p.id));

  const t0 = Date.now();
  const resultados = await executarComConcorrenciaLimitada(tasks, concorrenciaMax);
  const wallMs = Date.now() - t0;

  const sucesso = resultados.filter((r) => r.status === 201);
  const erros5xx = resultados.filter((r) => r.status >= 500);
  const timeouts = resultados.filter((r) => r.status === 0);
  const idsUnicos = new Set(sucesso.map((r) => r.id));
  const { min, p50, p95, p99, max } = percentis(resultados.map((r) => r.dt));

  console.log(`\n── Tier N=${N} (concorrência máx=${concorrenciaMax}) ──`);
  console.log(`  201 criadas: ${sucesso.length}/${N} · ids únicos: ${idsUnicos.size} · 5xx: ${erros5xx.length} · timeouts/erro-rede: ${timeouts.length}`);
  console.log(`  tempo de parede: ${wallMs}ms (${(wallMs / N).toFixed(1)}ms/req efetivo) · latência: min ${min.toFixed(0)}ms p50 ${p50.toFixed(0)}ms p95 ${p95.toFixed(0)}ms p99 ${p99.toFixed(0)}ms max ${max.toFixed(0)}ms`);
  if (erros5xx.length) console.log(`  amostra erro 5xx: ${JSON.stringify(erros5xx[0])}`);
  if (timeouts.length) console.log(`  amostra timeout/rede: ${JSON.stringify(timeouts[0])}`);

  // Verificação real no Postgres — não confia só na resposta HTTP.
  const idsArr = [...idsUnicos];
  const { rows: dbRows } = idsArr.length
    ? await pool.query(
      `select id, tenant_id, service_option_ids, status from corridas where id = ANY($1::uuid[])`,
      [idsArr],
    )
    : { rows: [] };
  const todasNoTenantCorreto = dbRows.every((r) => r.tenant_id === T1);
  const todasComServico = dbRows.every((r) => Array.isArray(r.service_option_ids) && r.service_option_ids.includes(SERVICO_ID));
  const todasSolicitada = dbRows.every((r) => r.status === 'SOLICITADA');

  console.log(`  Postgres: ${dbRows.length}/${idsArr.length} linhas confirmadas · tenant correto: ${todasNoTenantCorreto} · serviço anexado em todas: ${todasComServico} · status SOLICITADA em todas: ${todasSolicitada}`);

  return {
    N, sucesso: sucesso.length, erros5xx: erros5xx.length, timeouts: timeouts.length,
    idsUnicos: idsUnicos.size, dbConfirmadas: dbRows.length, todasNoTenantCorreto, todasComServico, todasSolicitada,
    p95, p99, wallMs,
    ids: idsArr,
  };
}

async function main() {
  console.log(`=== Fase 4 — Concorrência real (corridas com Serviço Personalizado anexado) ===`);
  console.log(`Serviço: ${SERVICO_ID} (valor fixo R$${VALOR_SERVICO}) · Tenant T1: ${T1}\n`);

  const tiers = [
    { N: 100, offset: 0, conc: 100 },
    { N: 500, offset: 100, conc: 200 },
    { N: 1000, offset: 600, conc: 300 },
    { N: 5000, offset: 1600, conc: 400 },
  ];

  const resultadosTiers = [];
  for (const t of tiers) {
    resultadosTiers.push(await rodarTier(t.N, t.offset, t.conc));
  }

  console.log('\n=== Resumo Fase 4 ===');
  let algumaFalha = false;
  for (const r of resultadosTiers) {
    const ok = r.sucesso === r.N && r.erros5xx === 0 && r.timeouts === 0 && r.idsUnicos === r.N
      && r.dbConfirmadas === r.N && r.todasNoTenantCorreto && r.todasComServico && r.todasSolicitada;
    if (!ok) algumaFalha = true;
    console.log(`[${ok ? 'OK ' : 'XX '}] N=${r.N}: ${r.sucesso}/${r.N} criadas, 0 5xx=${r.erros5xx === 0}, 0 timeout=${r.timeouts === 0}, ids únicos=${r.idsUnicos === r.N}, integridade Postgres=${r.dbConfirmadas === r.N && r.todasNoTenantCorreto && r.todasComServico}, p95=${r.p95.toFixed(0)}ms p99=${r.p99.toFixed(0)}ms`);
  }

  // Persiste os ids criados pra limpeza posterior (script 08b).
  fs.writeFileSync(
    path.join(__dirname, 'fase4-corridas-criadas.json'),
    JSON.stringify(resultadosTiers.flatMap((r) => r.ids)),
  );

  await pool.end();
  if (algumaFalha) process.exit(1);
}

main().catch((err) => { console.error('ERRO FATAL:', err); process.exit(1); });
