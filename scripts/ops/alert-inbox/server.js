// ─────────────────────────────────────────────────────────────────────────────
//  TechDriver — Alert Inbox (fallback de entrega de alertas, F-11 / F-12)
//
//  Recebe os webhooks do Alertmanager (e do AlertWebhook do backend) e:
//    1. grava cada alerta em NDJSON append-only (sobrevive a restart do
//       contêiner via volume nomeado `alert_inbox_data`);
//    2. expõe GET /alerts (últimos 200) e GET /health para verificação;
//    3. se ALERT_FORWARD_URL estiver definida (Slack/Discord real), repassa
//       o payload adiante — best-effort, nunca bloqueia a resposta 200.
//
//  Existe para eliminar a dependência de configuração manual externa: um
//  ambiente novo já nasce com ALERT_WEBHOOK_URL apontando pra cá, então
//  "nenhum alerta configurado" deixa de ser o estado padrão — o operador
//  troca para Slack/Discord/PagerDuty quando quiser, sem nunca ficar sem
//  NENHUM destino no meio do caminho.
// ─────────────────────────────────────────────────────────────────────────────
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 9099;
const DATA_DIR = process.env.DATA_DIR || '/data';
const LOG_FILE = path.join(DATA_DIR, 'alerts.ndjson');
const FORWARD_URL = process.env.ALERT_FORWARD_URL || '';

fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(LOG_FILE)) fs.writeFileSync(LOG_FILE, '');

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 2_000_000) req.destroy(); });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function tailLines(n) {
  const raw = fs.readFileSync(LOG_FILE, 'utf8').split('\n').filter(Boolean);
  return raw.slice(-n).map((l) => { try { return JSON.parse(l); } catch { return { raw: l }; } });
}

function forward(payload) {
  if (!FORWARD_URL) return;
  try {
    const url = new URL(FORWARD_URL);
    const lib = url.protocol === 'https:' ? require('https') : http;
    const req = lib.request(url, { method: 'POST', headers: { 'content-type': 'application/json' } });
    req.on('error', () => {}); // best-effort — nunca derruba o inbox
    req.end(JSON.stringify(payload));
  } catch { /* best-effort */ }
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ status: 'ok' }));
  }
  if (req.method === 'GET' && req.url.startsWith('/alerts')) {
    const n = Number(new URL(req.url, 'http://x').searchParams.get('limit') || 50);
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify(tailLines(n), null, 2));
  }
  if (req.method === 'POST') {
    const body = await readBody(req);
    let parsed;
    try { parsed = JSON.parse(body); } catch { parsed = { text: body }; }
    const entry = { receivedAt: new Date().toISOString(), source: req.url, payload: parsed };
    fs.appendFileSync(LOG_FILE, JSON.stringify(entry) + '\n');
    forward(entry);
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ received: true }));
  }
  res.writeHead(404);
  res.end();
});

server.listen(PORT, () => console.log(`[alert-inbox] ouvindo na porta ${PORT}, log em ${LOG_FILE}`));
