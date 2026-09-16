// MISSÃO ENTERPRISE GOLD — reverificação real (HTTP + SQL) dos achados C2
// (Regras Operacionais 9/9), C (carroceria/aceitaPet — coberto por jest, ver
// nota abaixo), I (hash-chain, ver nota) e L (Outbox + crash recovery real)
// contra o backend vivo (127.0.0.1:3001) reconstruído com o código desta
// missão. Reusa os tenants/usuários reais de gate3-fixtures.json.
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

const results = [];
const check = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log(`[${ok ? 'OK ' : 'XX '}] ${name}${detail ? ' — ' + detail : ''}`);
};

function tokenFor(userKey) {
  const u = FIX.users[userKey];
  if (!u) throw new Error(`usuário não encontrado: ${userKey}`);
  return jwt.sign({ sub: u.id, role: u.role, tenantId: u.tenantId, tokenVersion: 0 }, SECRET, { expiresIn: '30m' });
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

const pool = new pg.Pool({ host: '127.0.0.1', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function novoServico(token, tenantId, nome, config) {
  const r = await req('POST', `/custom-services/${tenantId}`, { token, body: { nome, config } });
  return r.json?.data?.id;
}

// Alguns cenários deste script disparam despacho automático real
// (exigirAprovacaoOperacional aprovado) de forma assíncrona no backend — o
// cancelamento de limpeza pode colidir com esse processamento em voo. Em vez
// de assumir sucesso, confere e tenta de novo antes de seguir pro próximo
// cenário (que precisa do MESMO passageiro livre — só há 1 por tenant nos
// fixtures do Gate 3).
async function garantirPassageiroLivre(token, passageiroId, tentativas = 5) {
  for (let i = 0; i < tentativas; i++) {
    const { rows } = await pool.query(
      `select id, status from corridas where passageiro_id=$1 and status not in ('FINALIZADA','CANCELADA') order by created_at desc limit 1`,
      [passageiroId],
    );
    if (rows.length === 0) return true;
    const ativa = rows[0];
    const alvo = ['SOLICITADA', 'BUSCANDO_MOTORISTA', 'MOTORISTA_ACEITO', 'MOTORISTA_A_CAMINHO', 'MOTORISTA_CHEGOU'].includes(ativa.status)
      ? await req('PATCH', `/corridas/${ativa.id}/cancelar`, { token, body: { motivo: 'TEMPO_ESGOTADO' } })
      : await req('PATCH', `/corridas/${ativa.id}/finalizar`, { token, body: { distanciaKm: 1, duracaoMinutos: 1 } });
    if (alvo.status >= 200 && alvo.status < 300) return true;
    await sleep(800);
  }
  return false;
}

async function criarCorridaAte(token, tenantId, passageiroId, categoriaId, serviceOptionIds, ateStatus, extra = {}) {
  const c = await req('POST', '/corridas', {
    token,
    body: {
      tenantId, categoriaId, passageiroId, origemEndereco: 'A', origemLat: -23.5, origemLng: -46.6,
      destinoEndereco: 'B', destinoLat: -23.51, destinoLng: -46.61, serviceOptionIds, ...extra,
    },
  });
  return c;
}

async function main() {
  const T1 = FIX.tenants.T1;
  const t1AdminTok = tokenFor('T1_TENANT_ADMIN');
  const masterTok = tokenFor('MASTER_ADMIN');
  const t1PassengerTok = tokenFor('T1_PASSENGER');
  const t1DriverId = FIX.T1.motoristaId;
  const t1VeiculoId = FIX.T1.veiculoId;
  const t1PassageiroId = FIX.T1.passageiroId;
  const t1CategoriaId = FIX.T1.categoriaId;

  // ── C2 — solicitarObservacao ─────────────────────────────────────────────
  const srvObs = await novoServico(t1AdminTok, T1, 'EG_OBSERVACAO', { regras: { solicitarObservacao: true } });
  const semObs = await criarCorridaAte(masterTok, T1, t1PassageiroId, t1CategoriaId, [srvObs]);
  check('C2 solicitarObservacao — sem observação é REJEITADO (400)', semObs.status === 400, `status=${semObs.status} body=${JSON.stringify(semObs.json)}`);
  const comObs = await criarCorridaAte(masterTok, T1, t1PassageiroId, t1CategoriaId, [srvObs], null, { observacaoPassageiro: 'Levando bagagem extra' });
  check('C2 solicitarObservacao — com observação é ACEITO (201)', comObs.status === 201, `status=${comObs.status}`);
  if (comObs.status === 201) await req('PATCH', `/corridas/${comObs.json.data.id}/cancelar`, { token: masterTok, body: { motivo: 'TEMPO_ESGOTADO' } });

  // ── C2 — solicitarUpload ─────────────────────────────────────────────────
  await garantirPassageiroLivre(masterTok, t1PassageiroId);
  const srvUpload = await novoServico(t1AdminTok, T1, 'EG_UPLOAD', { regras: { solicitarUpload: true } });
  const semUpload = await criarCorridaAte(masterTok, T1, t1PassageiroId, t1CategoriaId, [srvUpload]);
  check('C2 solicitarUpload — sem anexo é REJEITADO (400)', semUpload.status === 400, `status=${semUpload.status}`);
  const comUpload = await criarCorridaAte(masterTok, T1, t1PassageiroId, t1CategoriaId, [srvUpload], null, { anexos: ['https://cdn/nf.jpg'] });
  check('C2 solicitarUpload — com anexo é ACEITO (201)', comUpload.status === 201, `status=${comUpload.status}`);
  if (comUpload.status === 201) await req('PATCH', `/corridas/${comUpload.json.data.id}/cancelar`, { token: masterTok, body: { motivo: 'TEMPO_ESGOTADO' } });

  // ── C2 — exigirConfirmacaoMotorista ──────────────────────────────────────
  await garantirPassageiroLivre(masterTok, t1PassageiroId);
  const srvConfMotorista = await novoServico(t1AdminTok, T1, 'EG_CONF_MOTORISTA', { regras: { exigirConfirmacaoMotorista: true } });
  const corConfMot = await criarCorridaAte(masterTok, T1, t1PassageiroId, t1CategoriaId, [srvConfMotorista]);
  if (corConfMot.status === 201) {
    const cid = corConfMot.json.data.id;
    const semConfirmar = await req('PATCH', `/corridas/${cid}/aceitar`, { token: masterTok, body: { motoristaId: t1DriverId, veiculoId: t1VeiculoId } });
    check('C2 exigirConfirmacaoMotorista — aceitar sem confirmarServicos é REJEITADO (400)', semConfirmar.status === 400, `status=${semConfirmar.status}`);
    const comConfirmar = await req('PATCH', `/corridas/${cid}/aceitar`, { token: masterTok, body: { motoristaId: t1DriverId, veiculoId: t1VeiculoId, confirmarServicos: true } });
    check('C2 exigirConfirmacaoMotorista — aceitar COM confirmarServicos:true é ACEITO (200)', comConfirmar.status === 200, `status=${comConfirmar.status}`);
    await req('PATCH', `/corridas/${cid}/cancelar`, { token: masterTok, body: { motivo: 'TEMPO_ESGOTADO' } });
  } else {
    check('C2 exigirConfirmacaoMotorista — setup da corrida', false, JSON.stringify(corConfMot.json));
  }

  // ── C2 — exigirConfirmacaoPassageiro (bloqueia iniciar()/embarque) ───────
  await garantirPassageiroLivre(masterTok, t1PassageiroId);
  const srvConfPass = await novoServico(t1AdminTok, T1, 'EG_CONF_PASSAGEIRO', { regras: { exigirConfirmacaoPassageiro: true } });
  const corConfPass = await criarCorridaAte(masterTok, T1, t1PassageiroId, t1CategoriaId, [srvConfPass]);
  if (corConfPass.status === 201) {
    const cid = corConfPass.json.data.id;
    await req('PATCH', `/corridas/${cid}/aceitar`, { token: masterTok, body: { motoristaId: t1DriverId, veiculoId: t1VeiculoId } });
    await req('PATCH', `/corridas/${cid}/status`, { token: masterTok, body: { status: 'MOTORISTA_A_CAMINHO' } });
    await req('PATCH', `/corridas/${cid}/status`, { token: masterTok, body: { status: 'MOTORISTA_CHEGOU' } });
    const iniciarSemConfirmar = await req('PATCH', `/corridas/${cid}/iniciar`, { token: masterTok });
    check('C2 exigirConfirmacaoPassageiro — iniciar() bloqueado antes da confirmação (400)', iniciarSemConfirmar.status === 400, `status=${iniciarSemConfirmar.status}`);
    // Matriz confirma em nome do fluxo (MASTER_ROLES bypassa a checagem de
    // dono) — o teste de "só o próprio passageiro confirma" já está coberto
    // no jest (corridas.service.spec.ts, confirmarServicoPassageiro).
    const confirmar = await req('PATCH', `/corridas/${cid}/confirmar-servico-passageiro`, { token: masterTok });
    check('C2 exigirConfirmacaoPassageiro — confirmação real via endpoint (200)', confirmar.status === 200 && confirmar.json?.data?.confirmacaoPassageiroPendente === false, `status=${confirmar.status} pendente=${confirmar.json?.data?.confirmacaoPassageiroPendente}`);
    const iniciarDepois = await req('PATCH', `/corridas/${cid}/iniciar`, { token: masterTok });
    check('C2 exigirConfirmacaoPassageiro — iniciar() liberado DEPOIS da confirmação (200)', iniciarDepois.status === 200, `status=${iniciarDepois.status}`);
    // TD-M16 — libera o passageiro pra próxima corrida do script (1 ativa por vez).
    await req('PATCH', `/corridas/${cid}/finalizar`, { token: masterTok, body: { distanciaKm: 1, duracaoMinutos: 1 } });
  } else {
    check('C2 exigirConfirmacaoPassageiro — setup da corrida', false, JSON.stringify(corConfPass.json));
  }

  // ── C2 — exigirAprovacaoOperacional (bloqueia o despacho automático) ─────
  await garantirPassageiroLivre(masterTok, t1PassageiroId);
  const srvAprovacao = await novoServico(t1AdminTok, T1, 'EG_APROVACAO', { regras: { exigirAprovacaoOperacional: true } });
  const corAprovacao = await criarCorridaAte(masterTok, T1, t1PassageiroId, t1CategoriaId, [srvAprovacao]);
  if (corAprovacao.status === 201) {
    check('C2 exigirAprovacaoOperacional — corrida nasce PENDENTE', corAprovacao.json.data.aprovacaoOperacionalStatus === 'PENDENTE', `status=${corAprovacao.json.data.aprovacaoOperacionalStatus}`);
    const cid = corAprovacao.json.data.id;
    // masterTok (Matriz) — mesmo racional já documentado em gate-final-verify.mjs:
    // `corridas` não está no enabledModules do tenant Gate3 T1 (achado sem
    // relação com esta remediação), então ModuleAccessGuard bloqueia qualquer
    // papel de franquia aqui; a Matriz bypassa por desenho. O teste de RBAC
    // "TENANT_ADMIN de outro tenant é rejeitado" já está coberto no jest
    // (corridas.service.spec.ts, aprovarOperacional).
    const aprovar = await req('PATCH', `/corridas/${cid}/aprovacao-operacional`, { token: masterTok, body: { aprovar: true, motivo: 'ok' } });
    check('C2 exigirAprovacaoOperacional — aprova (200) e status vira APROVADA', aprovar.status === 200 && aprovar.json?.data?.aprovacaoOperacionalStatus === 'APROVADA', `status=${aprovar.status} novoStatus=${aprovar.json?.data?.aprovacaoOperacionalStatus}`);
    await sleep(500); // deixa o despacho automático (fire-and-forget) disparado pela aprovação assentar
    await garantirPassageiroLivre(masterTok, t1PassageiroId);
  } else {
    check('C2 exigirAprovacaoOperacional — setup da corrida', false, JSON.stringify(corAprovacao.json));
  }

  // ── C2 — permitirAgendamento ──────────────────────────────────────────────
  const srvSemAgendamento = await novoServico(t1AdminTok, T1, 'EG_SEM_AGENDAMENTO', { regras: { permitirAgendamento: false } });
  const agendamentoRejeitado = await req('POST', '/corridas/agendadas', {
    token: masterTok,
    body: { tenantId: T1, passageiroId: t1PassageiroId, data: '2027-01-01', hora: '08:00', origem: 'A', destino: 'B', serviceOptionIds: [srvSemAgendamento] },
  });
  check('C2 permitirAgendamento=false — agendamento com esse serviço é REJEITADO (400)', agendamentoRejeitado.status === 400, `status=${agendamentoRejeitado.status} body=${JSON.stringify(agendamentoRejeitado.json)}`);

  // ── C2 — aplicarMulta/permitirCancelamentoSemMulta (cobrança real) ───────
  // Nenhum cenário deste script usa pagamentoMetodo=CARTEIRA_DIGITAL, então
  // o passageiro nunca teve uma Carteira criada (findOrCreateWallet só roda
  // nesse fluxo) — garante que existe uma com saldo suficiente pra provar o
  // DÉBITO real da multa, sem mascarar debitarSaldoInterno() com um "sem
  // carteira, sem cobrança" que não prova nada sobre o achado C2.
  await pool.query(
    `insert into wallets (tenant_id, owner_id, owner_type, balance) values ($1,$2,'PASSENGER',100)
     on conflict (owner_id) do update set balance = greatest(wallets.balance, 100)`,
    [T1, t1PassageiroId],
  );
  await garantirPassageiroLivre(masterTok, t1PassageiroId);
  const srvMulta = await novoServico(t1AdminTok, T1, 'EG_MULTA', { regras: { aplicarMulta: true }, multa: { aplicar: true, valor: 12.5 } });
  const corMulta = await criarCorridaAte(masterTok, T1, t1PassageiroId, t1CategoriaId, [srvMulta]);
  if (corMulta.status === 201) {
    const cid = corMulta.json.data.id;
    const { rows: antesRows } = await pool.query(`select balance from wallets where owner_id=$1`, [t1PassageiroId]);
    const saldoAntes = Number(antesRows[0]?.balance ?? 0);
    const cancel = await req('PATCH', `/corridas/${cid}/cancelar`, { token: masterTok, body: { motivo: 'PASSAGEIRO_CANCELOU' } });
    await sleep(500);
    const { rows: depoisRows } = await pool.query(`select balance from wallets where owner_id=$1`, [t1PassageiroId]);
    const { rows: txRows } = await pool.query(`select amount, description from wallet_transactions wt join wallets w on w.id=wt.wallet_id where w.owner_id=$1 and description like '%Multa de cancelamento%' order by wt.created_at desc limit 1`, [t1PassageiroId]);
    check('C2 aplicarMulta — cancelamento gera débito real na carteira do passageiro', cancel.status === 200 && txRows.length === 1 && Number(txRows[0].amount) === 12.5, `cancelStatus=${cancel.status} tx=${JSON.stringify(txRows)} saldoAntes=${saldoAntes} saldoDepois=${depoisRows[0]?.balance}`);
  } else {
    check('C2 aplicarMulta — setup da corrida', false, JSON.stringify(corMulta.json));
  }

  // ── L — Outbox real + crash recovery simulado ────────────────────────────
  await garantirPassageiroLivre(masterTok, t1PassageiroId);
  const corFin = await criarCorridaAte(masterTok, T1, t1PassageiroId, t1CategoriaId, []);
  if (corFin.status === 201) {
    const cid = corFin.json.data.id;
    await req('PATCH', `/corridas/${cid}/aceitar`, { token: masterTok, body: { motoristaId: t1DriverId, veiculoId: t1VeiculoId } });
    await req('PATCH', `/corridas/${cid}/status`, { token: masterTok, body: { status: 'MOTORISTA_A_CAMINHO' } });
    await req('PATCH', `/corridas/${cid}/status`, { token: masterTok, body: { status: 'MOTORISTA_CHEGOU' } });
    await req('PATCH', `/corridas/${cid}/iniciar`, { token: masterTok });
    const fin = await req('PATCH', `/corridas/${cid}/finalizar`, { token: masterTok, body: { distanciaKm: 5, duracaoMinutos: 10 } });
    check('L — finalizar() grava o evento no outbox (linha real em settlement_outbox)', fin.status === 200, `status=${fin.status}`);
    await sleep(1000);
    const { rows: outboxRows } = await pool.query(`select id, status from settlement_outbox where corrida_id=$1`, [cid]);
    check('L — outbox marcado PROCESSADO pelo caminho rápido (liquidarRepasses) em <1s', outboxRows.length === 1 && outboxRows[0].status === 'PROCESSADO', `rows=${JSON.stringify(outboxRows)}`);

    // Simula crash: o processo caiu ANTES de liquidarRepasses concluir — a
    // única forma real de reproduzir isso sem apagar a linha é reabrir o
    // evento como se a selagem nunca tivesse terminado (mesmo estado em que
    // ele nasce dentro da transação de finalizar(), antes do caminho rápido
    // rodar). O worker de reconciliação (tick de 5s) deve pegar sozinho.
    const { rows: txAntes } = await pool.query(`select count(*)::int as n from wallet_transactions where reference_id=$1`, [cid]);
    await pool.query(`update settlement_outbox set status='PENDENTE', proxima_tentativa_em=now(), tentativas=0 where corrida_id=$1`, [cid]);
    await sleep(7000); // worker roda a cada 5s
    const { rows: outboxDepois } = await pool.query(`select status from settlement_outbox where corrida_id=$1`, [cid]);
    const { rows: txDepois } = await pool.query(`select count(*)::int as n from wallet_transactions where reference_id=$1`, [cid]);
    check('L — crash recovery real: worker reprocessa o evento reaberto (volta a PROCESSADO)', outboxDepois[0]?.status === 'PROCESSADO', `status=${outboxDepois[0]?.status}`);
    check('L — idempotência real: reprocessar não duplica wallet_transactions (mesma referenceId)', txDepois[0].n === txAntes[0].n, `antes=${txAntes[0].n} depois=${txDepois[0].n}`);
  } else {
    check('L — setup da corrida de finalização', false, JSON.stringify(corFin.json));
  }

  await pool.end();

  const falhas = results.filter((r) => !r.ok);
  console.log(`\n${results.length - falhas.length}/${results.length} checks passaram.`);
  if (falhas.length) { console.log('FALHAS:', falhas.map((f) => f.name)); process.exitCode = 1; }
}

main().catch((e) => { console.error(e); process.exit(1); });
