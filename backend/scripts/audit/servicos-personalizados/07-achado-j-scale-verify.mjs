// Missão Enterprise Gold Final (achado J) — verificação real de escala do
// seletor "Selecione o Serviço" contra o Postgres/backend vivos, com volume
// REAL inserido na tabela (não simulado): 50.720 registros no tenant T1
// (backend/scripts/audit/servicos-personalizados/... — ver git log/README).
// Mede latência real (min/p50/p95/max) de GET /custom-services/search nos
// 3 cenários que a tela usa: 1ª página sem busca, busca por nome, página
// final (offset alto).
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, 'gate3-fixtures.json'), 'utf8'));
const SECRET = process.env.JWT_SECRET;
if (!SECRET) throw new Error('defina JWT_SECRET');
const BASE = 'http://127.0.0.1:3001/api/v1';
const T1 = FIX.tenants.T1;

function tokenFor(userKey) {
  const u = FIX.users[userKey];
  return jwt.sign({ sub: u.id, role: u.role, tenantId: u.tenantId, tokenVersion: 0 }, SECRET, { expiresIn: '30m' });
}

async function amostra(urlPath, token, n = 25) {
  const tempos = [];
  let total = null;
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    const res = await fetch(BASE + urlPath, { headers: { Authorization: `Bearer ${token}` } });
    const json = await res.json();
    const dt = performance.now() - t0;
    if (res.status !== 200) throw new Error(`status ${res.status}: ${JSON.stringify(json)}`);
    total = json.total;
    tempos.push(dt);
  }
  tempos.sort((a, b) => a - b);
  const pct = (p) => tempos[Math.min(tempos.length - 1, Math.floor((p / 100) * tempos.length))];
  return { min: tempos[0], p50: pct(50), p95: pct(95), max: tempos[tempos.length - 1], total };
}

function fmt(r) {
  return `min ${r.min.toFixed(1)}ms · p50 ${r.p50.toFixed(1)}ms · p95 ${r.p95.toFixed(1)}ms · max ${r.max.toFixed(1)}ms (total real=${r.total})`;
}

async function main() {
  const masterTok = tokenFor('MASTER_ADMIN');

  console.log('=== Achado J — verificação real de escala (50.720 registros reais em custom_services, tenant T1) ===\n');

  const r1 = await amostra(`/custom-services/search?tenantId=${T1}&limit=30&offset=0`, masterTok);
  console.log(`1ª página (sem busca, limit=30):        ${fmt(r1)}`);

  const r2 = await amostra(`/custom-services/search?tenantId=${T1}&q=Pet&limit=30&offset=0`, masterTok);
  console.log(`Busca por nome ("Pet"):                  ${fmt(r2)}`);

  const r3 = await amostra(`/custom-services/search?tenantId=${T1}&limit=30&offset=50000`, masterTok);
  console.log(`Página final (offset=50000):             ${fmt(r3)}`);

  const r4 = await amostra(`/custom-services/search?tenantId=${T1}&q=Executivo&limit=30&offset=0`, masterTok);
  console.log(`Busca por nome ("Executivo"):             ${fmt(r4)}`);

  console.log('\n=== Payload real do 1º item (confirma shape {data,total}, nunca a lista inteira) ===');
  const bodyRes = await fetch(`${BASE}/custom-services/search?tenantId=${T1}&limit=2`, { headers: { Authorization: `Bearer ${masterTok}` } });
  const body = await bodyRes.json();
  console.log(`data.length=${body.data.length} (nunca ${body.total} inteiro) total=${body.total}`);

  const okLatency = [r1, r2, r3, r4].every((r) => r.p95 < 200);
  console.log(`\n${okLatency ? 'OK ' : 'XX '} p95 < 200ms em todos os cenários (nunca "trava" independente do volume total)`);
  if (!okLatency) process.exit(1);
}

main().catch((err) => { console.error('ERRO FATAL:', err); process.exit(1); });
