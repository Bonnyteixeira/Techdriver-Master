import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
// ─────────────────────────────────────────────────────────────────────────────
//  E2E — fluxo completo da corrida com RLS LIGADO (DB_RLS_ENFORCED=true).
//
//  Passageiro (cartão tokenizado) solicita → cobrança no cartão na confirmação
//  (PaymentsService.processarCobrancaCartao: roteamento de gateway com elevação
//  DECLARADA `pagamentos:roteamento-de-gateway`) → despacho convoca o motorista
//  online → motorista vê a oferta, aceita (REST) e espelha `ride.accept` no
//  WebSocket → dirige com pings (WS `driver.location.update` + REST
//  /tracking/location) → chegou → inicia → dirige → finaliza → liquidação.
//
//  Critério de aprovação: todas as etapas com o status HTTP esperado, o
//  passageiro recebe os eventos de tempo real, a corrida termina FINALIZADA com
//  pagamento APROVADO no cartão, e o contador
//  `techdriver_rls_queries_sem_contexto_total` NÃO se move durante o fluxo.
//
//    JWT_SECRET=... METRICS_TOKEN=... PGPASSWORD=... node scripts/audit/e2e-corrida-rls/fluxo.mjs
//
//  Tokens de motorista/passageiro: assinados com o JWT_SECRET da stack, mesmas
//  claims do login real (a JwtStrategy revalida conta, papel e status no banco a
//  cada request) — evita trocar a senha de contas reais só para o teste.
// ─────────────────────────────────────────────────────────────────────────────
import { createRequire } from 'node:module';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(aqui, '../../..');
const require = createRequire(path.join(raiz, 'package.json'));
const jwt = require('jsonwebtoken');
const { Client } = require('pg');
const { io } = require('socket.io-client');

const BASE = process.env.BASE || 'http://127.0.0.1:3001';
const API = `${BASE}/api/v1`;
const TENANT = process.env.TENANT || 'def3946b-4bf5-4726-8331-eead35591a61';
const EMAIL_MOTORISTA = process.env.EMAIL_MOTORISTA || 'g3-t1-driver@x.test';
const EMAIL_PASSAGEIRO = process.env.EMAIL_PASSAGEIRO || 'g3-t1-passenger@x.test';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const etapas = [];
function etapa(nome, ok, detalhe = '') {
  etapas.push({ nome, ok, detalhe });
  console.log(`${ok ? '  ✔' : '  ✘'} ${nome}${detalhe ? ` — ${detalhe}` : ''}`);
  if (!ok) throw new Error(`etapa falhou: ${nome} (${detalhe})`);
}

async function req(metodo, url, token, corpo) {
  const r = await fetch(`${API}${url}`, {
    method: metodo,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  let j = null;
  try { j = await r.json(); } catch { /* sem corpo */ }
  return { status: r.status, j };
}

async function contadorSemContexto() {
  const r = await fetch(`${API}/metrics`, { headers: { authorization: `Bearer ${process.env.METRICS_TOKEN}` } });
  if (r.status !== 200) throw new Error(`/metrics → ${r.status}`);
  const txt = await r.text();
  const series = {};
  let total = 0;
  for (const l of txt.split('\n')) {
    const m = l.match(/^techdriver_rls_queries_sem_contexto_total(\{[^}]*\})?\s+([0-9.e+]+)/);
    if (m) { series[m[1] ?? '{}'] = Number(m[2]); total += Number(m[2]); }
  }
  return { total, series };
}

function cpfValido() {
  const n = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  const dv = (arr) => { const s = arr.reduce((a, d, i) => a + d * (arr.length + 1 - i), 0); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  n.push(dv(n)); n.push(dv(n));
  return n.join('');
}

function conectar(token, nome, eventos) {
  return new Promise((resolve, reject) => {
    const s = io(`${BASE}/events`, { transports: ['websocket'], auth: { token }, reconnection: false, timeout: 8000 });
    s.onAny((ev, payload) => eventos.push({ ev, payload, em: Date.now() }));
    s.on('connect', () => resolve(s));
    s.on('connect_error', (e) => reject(new Error(`${nome}: ${e.message}`)));
    s.on('exception', (e) => eventos.push({ ev: 'exception', payload: e }));
  });
}

function emitir(s, ev, payload) {
  return new Promise((resolve) => {
    s.timeout(5000).emit(ev, payload, (err, resp) => resolve({ err: err?.message ?? null, resp }));
    // handlers deste gateway não devolvem ack — o timeout vira "sem erro" se nenhuma exception chegar
  });
}

async function main() {
  const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
  await db.connect();
  const usuario = async (email) => (await db.query('SELECT id, email, role, tenant_id FROM users WHERE email = $1', [email])).rows[0];
  const mot = await usuario(EMAIL_MOTORISTA);
  const pas = await usuario(EMAIL_PASSAGEIRO);
  const assinar = (u) => jwt.sign({ sub: u.id, email: u.email, role: u.role, tenantId: u.tenant_id }, process.env.JWT_SECRET, { expiresIn: '30m' });
  const tMot = assinar(mot);
  const tPas = assinar(pas);
  const [motorista] = (await db.query(`SELECT id FROM motoristas WHERE user_id = $1`, [mot.id])).rows;
  const [veiculo] = (await db.query(`SELECT id FROM veiculos WHERE motorista_id = $1 AND status = 'ATIVO' LIMIT 1`, [motorista.id])).rows;
  const [categoria] = (await db.query(`SELECT id FROM service_categories WHERE tenant_id = $1 AND active AND deleted_at IS NULL AND vehicle_type = 'CARRO' LIMIT 1`, [TENANT])).rows;

  // Limpeza: corrida aberta de uma execução anterior interrompida bloquearia a
  // nova solicitação (409 "já tem uma corrida em andamento").
  const [pasPerfil] = (await db.query(`SELECT id FROM passageiros WHERE user_id = $1`, [pas.id])).rows;
  const limpas = await db.query(
    `UPDATE corridas SET status = 'CANCELADA', cancelamento_motivo = 'PROBLEMA_TECNICO', cancelamento_descricao = 'limpeza do harness E2E', cancelado_at = now()
      WHERE (passageiro_id = $1 OR motorista_id = $2) AND status NOT IN ('FINALIZADA', 'CANCELADA')`, [pasPerfil.id, motorista.id]);
  if (limpas.rowCount) console.log(`  (limpeza: ${limpas.rowCount} corrida(s) aberta(s) de execução anterior canceladas)`);

  console.log(`RLS no backend: DB_RLS_ENFORCED=${process.env.DB_RLS_ENFORCED_BACKEND ?? '(ver docker exec)'}`);
  const antes = await contadorSemContexto();
  console.log(`contador sem contexto ANTES: ${antes.total}`);

  // Origem/destino em Bebedouro-SP (região dos fixtures de mapa do projeto).
  const origem = { lat: -20.9491, lng: -48.4791 };
  const destino = { lat: -20.9380, lng: -48.4650 };

  // 0. Gateway Asaas DE REDE (tenant nulo), Sandbox e sem chave → adapter em
  // dry-run. Criado pela Matriz via API. É o caso que exige a elevação
  // declarada: a franquia/passageiro não enxerga linha de rede no banco (RLS),
  // só a tokenização a lê via executarComoRede('pagamentos:gateway-de-rede-tokenizacao').
  const [redeAsaas] = (await db.query(`SELECT id FROM tenant_payment_providers WHERE tenant_id IS NULL AND fornecedor = 'ASAAS' AND status = 'ATIVO'`)).rows;
  if (!redeAsaas) {
    const tMatriz = assinar(await usuario(process.env.EMAIL_MATRIZ || 'rls-fasec-master_admin@teste.invalid'));
    const gw = await req('POST', '/payment-providers/gateways', tMatriz, { nome: 'Asaas Sandbox E2E (dry-run, sem chave)', fornecedor: 'ASAAS', ambiente: 'Sandbox' });
    etapa('Matriz cadastra gateway Asaas de rede (Sandbox, sem chave)', gw.status === 201, `HTTP ${gw.status} ${gw.j?.message ?? ''}`);
    // Só vira ATIVO passando no teste de conectividade REAL (exige chave Asaas).
    // Sem conta sandbox no ambiente local, a fixture ativa direto no banco.
    await db.query(`UPDATE tenant_payment_providers SET status = 'ATIVO' WHERE id = $1`, [gw.j.data.id]);
    etapa('gateway de rede ATIVO (fixture: sem chave não há teste de conectividade)', true, gw.j.data.id);
  }
  const [{ n: gatewaysVisiveis }] = (await db.query(`SELECT count(*)::int n FROM tenant_payment_providers WHERE tenant_id IS NULL`)).rows;
  etapa('gateway de rede existe (visto pelo papel do harness, fora do RLS)', gatewaysVisiveis > 0);

  // 1. Passageiro garante um cartão principal (tokenização pelo próprio endpoint).
  let cartoes = await req('GET', '/passengers/me/cards', tPas);
  const temPrincipal = (cartoes.j?.data ?? []).some((c) => c.isPrincipal);
  if (!temPrincipal) {
    const tk = await req('POST', '/passengers/me/cards', tPas, {
      holderName: 'PASSAGEIRO E2E RLS', number: '5162306219378829', expiryMonth: '12', expiryYear: String(new Date().getFullYear() + 3),
      ccv: '318', holderDocument: cpfValido(), tipo: 'CREDITO',
    });
    etapa('passageiro tokeniza cartão de teste', tk.status === 201 || tk.status === 200, `HTTP ${tk.status} ${tk.j?.message ?? ''}`);
    cartoes = await req('GET', '/passengers/me/cards', tPas);
  }
  const principal = (cartoes.j?.data ?? []).find((c) => c.isPrincipal);
  etapa('passageiro tem cartão principal', !!principal, principal ? `${principal.brand ?? ''} •••• ${principal.last4 ?? ''}` : JSON.stringify(cartoes.j).slice(0, 150));

  // 2. Tempo real: os dois apps conectados ao gateway /events.
  const evMot = []; const evPas = [];
  const sMot = await conectar(tMot, 'motorista', evMot);
  const sPas = await conectar(tPas, 'passageiro', evPas);
  etapa('motorista e passageiro conectados no WebSocket /events', sMot.connected && sPas.connected);

  // 3. Motorista fica online na origem (ping REST, como o app faz em segundo plano).
  const ping0 = await req('POST', '/tracking/location', tMot, { latitude: origem.lat + 0.002, longitude: origem.lng + 0.002, recordedAt: new Date().toISOString() });
  etapa('motorista online (POST /tracking/location)', ping0.status === 201 || ping0.status === 200, `HTTP ${ping0.status}`);

  // 4. Passageiro confirma a corrida no cartão → cobrança + despacho.
  const nova = await req('POST', '/corridas', tPas, {
    tenantId: TENANT, passageiroId: '00000000-0000-0000-0000-000000000000', // ignorados para PASSENGER (CAT-03)
    origemEndereco: 'Praça Central, Bebedouro-SP', origemLat: origem.lat, origemLng: origem.lng,
    destinoEndereco: 'Av. Brasil, Bebedouro-SP', destinoLat: destino.lat, destinoLng: destino.lng,
    pagamentoMetodo: 'CARTAO_CREDITO', categoriaId: categoria.id,
  });
  etapa('passageiro solicita corrida com cartão (POST /corridas)', nova.status === 201, `HTTP ${nova.status} ${nova.j?.message ?? ''}`);
  const corrida = nova.j.data;
  etapa('cobrança no cartão aprovada na confirmação', corrida.pagamentoStatus === 'APROVADO', `pagamentoStatus=${corrida.pagamentoStatus}`);
  etapa('despacho convocou o motorista', corrida.status === 'BUSCANDO_MOTORISTA' && (corrida.motoristasConvocados ?? []).includes(motorista.id),
    `status=${corrida.status} convocados=${(corrida.motoristasConvocados ?? []).length}`);
  const [pag] = (await db.query(`SELECT id, status, method, amount FROM payments WHERE ride_id = $1`, [corrida.id])).rows;
  etapa('linha em payments: CARTAO_CREDITO APROVADO', pag?.status === 'APROVADO' && pag?.method === 'CARTAO_CREDITO', `R$ ${pag?.amount}`);

  // 5. Passageiro entra na sala da corrida; motorista vê a oferta e aceita.
  await emitir(sPas, 'ride.join', { rideId: corrida.id });
  const oferta = await req('GET', '/corridas/oferta-pendente', tMot);
  etapa('motorista recebe a oferta (GET /corridas/oferta-pendente)', oferta.status === 200 && oferta.j?.data?.corridaId === corrida.id, `HTTP ${oferta.status}`);
  const aceite = await req('PATCH', `/corridas/${corrida.id}/aceitar`, tMot, { motoristaId: motorista.id, veiculoId: veiculo.id, latitude: origem.lat + 0.002, longitude: origem.lng + 0.002 });
  etapa('motorista aceita (PATCH /aceitar)', aceite.status === 200 && aceite.j?.data?.status === 'MOTORISTA_ACEITO', `HTTP ${aceite.status} ${aceite.j?.data?.status ?? aceite.j?.message}`);
  await emitir(sMot, 'ride.accept', { rideId: corrida.id, estimatedArrivalMinutes: 3 });
  await sleep(800);
  etapa('passageiro recebe ride.accepted pelo WebSocket', evPas.some((e) => e.ev === 'ride.accepted' && e.payload?.rideId === corrida.id));

  // 6. Motorista a caminho — dirige até a origem com pings WS + REST.
  const caminho = await req('PATCH', `/corridas/${corrida.id}/status`, tMot, { status: 'MOTORISTA_A_CAMINHO', latitude: origem.lat + 0.002, longitude: origem.lng + 0.002 });
  etapa('MOTORISTA_A_CAMINHO', caminho.status === 200, `HTTP ${caminho.status} ${caminho.j?.message ?? ''}`);
  const dirigir = async (de, para, passos) => {
    for (let i = 1; i <= passos; i++) {
      const lat = de.lat + ((para.lat - de.lat) * i) / passos;
      const lng = de.lng + ((para.lng - de.lng) * i) / passos;
      await emitir(sMot, 'driver.location.update', { rideId: corrida.id, lat, lng, heading: 45, speed: 8 });
      const r = await req('POST', '/tracking/location', tMot, { rideId: corrida.id, latitude: lat, longitude: lng, recordedAt: new Date().toISOString() });
      if (r.status >= 300) return r.status;
      await sleep(250);
    }
    return 201;
  };
  const d1 = await dirigir({ lat: origem.lat + 0.002, lng: origem.lng + 0.002 }, origem, 5);
  etapa('motorista dirige até o embarque (5 pings WS + REST)', d1 < 300, `último HTTP ${d1}`);
  await sleep(500);
  etapa('passageiro recebe driver.location em tempo real', evPas.filter((e) => e.ev === 'driver.location').length >= 5,
    `${evPas.filter((e) => e.ev === 'driver.location').length} eventos`);

  const chegou = await req('PATCH', `/corridas/${corrida.id}/status`, tMot, { status: 'MOTORISTA_CHEGOU', latitude: origem.lat, longitude: origem.lng });
  etapa('MOTORISTA_CHEGOU', chegou.status === 200, `HTTP ${chegou.status} ${chegou.j?.message ?? ''}`);
  await emitir(sMot, 'ride.arrived', { rideId: corrida.id });

  const [{ pin_embarque: pin } = {}] = (await db.query(`SELECT * FROM corridas WHERE id = $1`, [corrida.id])).rows;
  const ini = await req('PATCH', `/corridas/${corrida.id}/iniciar`, tMot, pin ? { pin } : {});
  etapa('EM_ANDAMENTO (PATCH /iniciar)', ini.status === 200 && ini.j?.data?.status === 'EM_ANDAMENTO', `HTTP ${ini.status} ${ini.j?.data?.status ?? ini.j?.message}`);

  const d2 = await dirigir(origem, destino, 8);
  etapa('motorista dirige até o destino (8 pings WS + REST)', d2 < 300, `último HTTP ${d2}`);

  const fim = await req('PATCH', `/corridas/${corrida.id}/finalizar`, tMot, { distanciaKm: 2.1, duracaoMinutos: 7 });
  etapa('FINALIZADA (PATCH /finalizar)', fim.status === 200 && fim.j?.data?.status === 'FINALIZADA', `HTTP ${fim.status} valor=${fim.j?.data?.valorTotal ?? fim.j?.message}`);
  await emitir(sMot, 'ride.complete', { rideId: corrida.id });
  await sleep(2500); // reconciliação/liquidação são assíncronas (void ... .catch)

  const [c] = (await db.query(`SELECT status, pagamento_status, valor_total FROM corridas WHERE id = $1`, [corrida.id])).rows;
  const pags = (await db.query(`SELECT status, method, amount FROM payments WHERE ride_id = $1`, [corrida.id])).rows;
  const liq = (await db.query(`SELECT type, amount FROM wallet_transactions WHERE reference_id = $1`, [corrida.id])).rows;
  etapa('banco: corrida FINALIZADA + pagamento APROVADO', c.status === 'FINALIZADA' && pags.length === 1 && pags[0].status === 'APROVADO',
    `valor_total=${c.valor_total} payments=${pags.map((p) => `${p.method}/${p.status}/${p.amount}`).join(',')}`);
  etapa('liquidação gravada em wallet_transactions', liq.length > 0, liq.map((l) => `${l.type}:${l.amount}`).join(' '));
  etapa('passageiro recebe ride.completed pelo WebSocket', evPas.some((e) => e.ev === 'ride.completed'));
  const excecoes = [...evMot, ...evPas].filter((e) => e.ev === 'exception');
  etapa('nenhuma exceção no WebSocket', excecoes.length === 0, excecoes.map((e) => JSON.stringify(e.payload)).join(' | '));

  sMot.close(); sPas.close();
  await sleep(1500);
  const depois = await contadorSemContexto();
  const novas = Object.entries(depois.series).filter(([k, v]) => v !== (antes.series[k] ?? 0));
  etapa('contador de queries SEM contexto RLS não se moveu durante o fluxo', depois.total === antes.total,
    `antes=${antes.total} depois=${depois.total}${novas.length ? ` séries: ${novas.map(([k, v]) => `${k}=${v}`).join(' ')}` : ''}`);

  const saida = {
    quando: new Date().toISOString(), tenant: TENANT, corridaId: corrida.id,
    contadorSemContexto: { antes: antes.total, depois: depois.total },
    eventosPassageiro: evPas.map((e) => e.ev), etapas,
  };
  fs.writeFileSync(path.join(aqui, 'evidencia.json'), JSON.stringify(saida, null, 2));
  await db.end();
  console.log(`\n${etapas.length}/${etapas.length} etapas OK — evidência em evidencia.json`);
}

main().catch((e) => { console.error(`\nFALHOU: ${e.message}`); fs.writeFileSync(path.join(aqui, 'evidencia.json'), JSON.stringify({ falhou: e.message, etapas }, null, 2)); process.exit(1); });
