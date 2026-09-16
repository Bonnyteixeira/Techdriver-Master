// Missão Enterprise Gold Final — Fase 5 (Chaos Engineering real). Mata e
// reinicia containers reais (docker compose kill/start) do stack vivo deste
// ambiente, com escrita marcada ANTES e verificação de integridade DEPOIS —
// mesma técnica já certificada no Gate 3 original ("CHAOS-MARKER-PRE-RESTART"),
// estendida aqui pros combos que o Gate 3 não tinha feito ainda: Backend+Redis,
// Backend+Postgres, Backend+Redis+Postgres SIMULTÂNEOS.
import { execSync } from 'child_process';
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
const REPO_ROOT = path.resolve(__dirname, '../../../../');

const pool = new pg.Pool({ host: '127.0.0.1', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
// node-postgres emite 'error' num client OCIOSO do pool quando a conexão
// morre por fora (exatamente o que "docker kill postgres" faz) — sem este
// listener, o processo Node inteiro derruba com um erro não tratado. Isto é
// esperado durante o próprio chaos (é o comportamento que estamos testando);
// só engole o evento, uma query nova cria uma conexão nova quando o Postgres
// voltar.
pool.on('error', () => {});

function tok(userKey) {
  const u = FIX.users[userKey];
  return jwt.sign({ sub: u.id, role: u.role, tenantId: u.tenantId, tokenVersion: 0 }, SECRET, { expiresIn: '2h' });
}

async function req(method, urlPath, { token, body } = {}) {
  try {
    const res = await fetch(BASE + urlPath, {
      method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let json = null; try { json = await res.json(); } catch { /* */ }
    return { status: res.status, json };
  } catch (err) {
    return { status: 0, json: null, error: String(err) };
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function dockerCompose(args) {
  return execSync(`docker compose ${args}`, { cwd: REPO_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

async function esperarBackendSaudavel(timeoutMs = 60000) {
  // `status` geral do /health pode ficar "degraded" por filas BullMQ com job
  // falho antigo (não relacionado a este chaos) — o que importa aqui é
  // services.database/redis realmente "ok", não o agregado.
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const r = await req('GET', '/health').catch(() => null);
    if (r && r.status === 200 && r.json?.services?.database === 'ok' && r.json?.services?.redis === 'ok') return true;
    await sleep(1000);
  }
  return false;
}

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok, detail }); console.log(`[${ok ? 'OK ' : 'XX '}] ${name}${detail ? ' — ' + detail : ''}`); };

async function cenarioMarcadorSimples(nomeCenario, containers) {
  console.log(`\n=== Chaos: ${nomeCenario} (mata ${containers.join('+')}) ===`);
  const marcador = `CHAOS-${nomeCenario.replace(/\s+/g, '-')}-${Date.now()}`;
  const t1AdminTok = tok('T1_TENANT_ADMIN');

  const antes = await req('POST', `/custom-services/${T1}`, { token: t1AdminTok, body: { nome: marcador, config: { precificacao: { tipo: 'FIXO', valor: 1 } } } });
  check(`${nomeCenario} — grava marcador ANTES do chaos`, antes.status === 201, `status=${antes.status}`);
  const marcadorId = antes.json?.data?.id;

  console.log(`  matando: ${containers.join(', ')}...`);
  dockerCompose(`kill ${containers.join(' ')}`);
  await sleep(3000);
  console.log(`  reiniciando: ${containers.join(', ')}...`);
  dockerCompose(`start ${containers.join(' ')}`);

  const saudavel = await esperarBackendSaudavel(90000);
  check(`${nomeCenario} — backend volta saudável (GET /health database:ok)`, saudavel);

  if (!saudavel) return; // sem sentido continuar verificações se nem saudável voltou

  const depois = await req('GET', `/custom-services/${marcadorId}`, { token: t1AdminTok });
  check(`${nomeCenario} — marcador pré-chaos continua intacto no Postgres`, depois.status === 200 && depois.json?.data?.nome === marcador, `status=${depois.status} nome=${depois.json?.data?.nome}`);

  const escritaPos = await req('POST', `/custom-services/${T1}`, { token: t1AdminTok, body: { nome: `${marcador}-POS`, config: {} } });
  check(`${nomeCenario} — nova escrita PÓS-recuperação funciona`, escritaPos.status === 201, `status=${escritaPos.status}`);

  const { rows } = await pool.query(`select action, resource_id from audit_logs where resource='custom_service' and resource_id=$1`, [marcadorId]);
  check(`${nomeCenario} — auditoria do marcador sobreviveu (audit_logs real)`, rows.length > 0 && rows[0].action === 'CUSTOM_SERVICE_CRIACAO', `rows=${JSON.stringify(rows)}`);
}

// Cenário dedicado — Outbox/Liquidação sobrevivendo a um crash de PROCESSO
// real do backend (não uma simulação com o processo vivo, como no achado L
// original). Corrida real percorre o ciclo até FINALIZADA (Outbox nasce
// processado pelo caminho rápido); reabrimos pro estado PENDENTE (mesmo
// estado real em que nasceria se o processo tivesse caído antes do caminho
// rápido terminar) e SÓ ENTÃO matamos/reiniciamos o backend de verdade.
async function cenarioOutboxComCrashReal() {
  console.log(`\n=== Chaos: Outbox/Liquidação sobrevive a crash real do backend ===`);
  const masterTok = tok('MASTER_ADMIN');
  const t1DriverId = FIX.T1.motoristaId;
  const t1VeiculoId = FIX.T1.veiculoId;
  const t1PassageiroId = FIX.T1.passageiroId;
  const t1CategoriaId = FIX.T1.categoriaId;

  await pool.query(
    `update corridas set status='CANCELADA' where passageiro_id=$1 and status not in ('FINALIZADA','CANCELADA')`,
    [t1PassageiroId],
  );

  const criada = await req('POST', '/corridas', {
    token: masterTok,
    body: {
      tenantId: T1, passageiroId: t1PassageiroId, categoriaId: t1CategoriaId,
      origemEndereco: 'A', origemLat: -23.5, origemLng: -46.6,
      destinoEndereco: 'B', destinoLat: -23.51, destinoLng: -46.61,
      pagamentoMetodo: 'DINHEIRO',
    },
  });
  const cid = criada.json?.data?.id;
  check('Outbox/crash — corrida real criada', criada.status === 201, `status=${criada.status}`);
  if (!cid) return;

  await req('PATCH', `/corridas/${cid}/aceitar`, { token: masterTok, body: { motoristaId: t1DriverId, veiculoId: t1VeiculoId } });
  await req('PATCH', `/corridas/${cid}/status`, { token: masterTok, body: { status: 'MOTORISTA_A_CAMINHO' } });
  await req('PATCH', `/corridas/${cid}/status`, { token: masterTok, body: { status: 'MOTORISTA_CHEGOU' } });
  await req('PATCH', `/corridas/${cid}/iniciar`, { token: masterTok });
  const fin = await req('PATCH', `/corridas/${cid}/finalizar`, { token: masterTok, body: { distanciaKm: 5, duracaoMinutos: 10 } });
  check('Outbox/crash — corrida finalizada com sucesso', fin.status === 200, `status=${fin.status}`);

  // Dá tempo real pro caminho rápido (fire-and-forget) processar — só um
  // dado informativo aqui (não decide o teste): o que importa é o estado
  // FINAL antes de forçar PENDENTE, não a velocidade do caminho rápido.
  await sleep(4000);
  const { rows: antesReabrir } = await pool.query(`select status from settlement_outbox where corrida_id=$1`, [cid]);
  console.log(`  (informativo) status do evento antes de reabrir: ${antesReabrir[0]?.status}`);

  // `reference_id = corrida.id` — mesma referência usada pelo repasse ao
  // motorista/retenção da franquia (ver CorridasService.liquidarRepasses);
  // `settlement_outbox.payload` não carrega um "referenceId" próprio (é só
  // {valorMotorista, comissaoPlataforma, valorFranquiaServicos, splits...}).
  const { rows: txAntes } = await pool.query(`select count(*)::int as n from wallet_transactions where reference_id=$1`, [cid]);

  // Força o estado real de "processo caiu antes do caminho rápido terminar"
  // — o mesmo estado em que QUALQUER evento novo nasce (ver achado L),
  // independente de o caminho rápido já ter processado ou não a tempo.
  await pool.query(`update settlement_outbox set status='PENDENTE', tentativas=0, processado_em=null where corrida_id=$1`, [cid]);

  console.log('  matando backend (processo real, não simulação)...');
  dockerCompose('kill backend');
  await sleep(3000);
  console.log('  reiniciando backend...');
  dockerCompose('start backend');
  const saudavel = await esperarBackendSaudavel(90000);
  check('Outbox/crash — backend volta saudável depois do kill real', saudavel);
  if (!saudavel) return;

  // Worker de reconciliação roda a cada 5s, independente — sem reenviar
  // nenhuma chamada HTTP, só esperando o próprio backend reprocessar sozinho.
  await sleep(8000);
  const { rows: depoisReabrir } = await pool.query(`select status from settlement_outbox where corrida_id=$1`, [cid]);
  check('Outbox/crash — worker de reconciliação reprocessou sozinho após o restart (PENDENTE→PROCESSADO)', depoisReabrir[0]?.status === 'PROCESSADO', `status=${depoisReabrir[0]?.status}`);

  const { rows: txDepois } = await pool.query(`select count(*)::int as n from wallet_transactions where reference_id=$1`, [cid]);
  check('Outbox/crash — reprocessar depois do crash NÃO duplicou crédito na carteira (idempotência real)', txDepois[0]?.n === txAntes[0]?.n, `antes=${txAntes[0]?.n} depois=${txDepois[0]?.n}`);
}

async function main() {
  console.log('=== Fase 5 — Chaos Engineering real (docker kill/start no stack vivo) ===');

  if (!process.env.SO_OUTBOX) {
    await cenarioMarcadorSimples('Backend isolado', ['backend']);
    await cenarioMarcadorSimples('Redis isolado', ['redis']);
    await cenarioMarcadorSimples('Postgres isolado', ['postgres']);
    await cenarioMarcadorSimples('Backend mais Redis simultaneos', ['backend', 'redis']);
    await cenarioMarcadorSimples('Backend mais Postgres simultaneos', ['backend', 'postgres']);
    await cenarioMarcadorSimples('Backend Redis Postgres simultaneos', ['backend', 'redis', 'postgres']);
  }

  await cenarioOutboxComCrashReal();

  console.log('\n=== Resumo Fase 5 ===');
  const falhas = results.filter((r) => !r.ok);
  console.log(`${results.length - falhas.length}/${results.length} checks OK`);
  await pool.end();
  if (falhas.length) {
    console.log('\nFALHAS:');
    for (const f of falhas) console.log(` - ${f.name}: ${f.detail}`);
    process.exit(1);
  }
}

main().catch((err) => { console.error('ERRO FATAL:', err); process.exit(1); });
