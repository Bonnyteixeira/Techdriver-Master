// Reteste isolado do ataque JWT — mede corretamente: Socket.IO sempre completa
// o handshake de transporte ANTES do handleConnection validar o token; um
// token inválido gera client.emit('exception') seguido de client.disconnect()
// no MESMO tick de handleConnection — não basta observar 'connect'.
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const { io } = require('socket.io-client');

const WS = 'http://127.0.0.1:3001/events';

function testarToken(nome, token) {
  return new Promise((resolve) => {
    const socket = io(WS, { auth: { token }, transports: ['websocket'], reconnection: false, timeout: 5000 });
    let exceptionMsg = null;
    let desconectado = false;
    let seguiuVivoApos1500ms = false;

    socket.on('exception', (e) => { exceptionMsg = e?.message ?? String(e); });
    socket.on('disconnect', () => { desconectado = true; });
    socket.on('connect_error', (e) => { exceptionMsg = exceptionMsg ?? `connect_error: ${e.message}`; desconectado = true; });

    setTimeout(() => {
      seguiuVivoApos1500ms = socket.connected;
      socket.disconnect();
      console.log(`  [${nome}] exception=${exceptionMsg ?? '(nenhuma)'} | desconectado_pelo_servidor=${desconectado} | ainda_conectado_apos_1.5s=${seguiuVivoApos1500ms}`);
      resolve({ nome, rejeitado: desconectado && !seguiuVivoApos1500ms, exceptionMsg, seguiuVivoApos1500ms });
    }, 1500);
  });
}

// Cria um usuário real dedicado (não depende de seed de ambiente).
const argon2 = require('argon2');
const { Client } = require('pg');
const { randomUUID } = await import('node:crypto');
const API = 'http://127.0.0.1:3001/api/v1';
const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
await db.connect();
const hash = await argon2.hash('JwtRetest!2026', { type: argon2.argon2id });
const tid = randomUUID();
await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,'JwtRT',$2,'jwtrt@x.test','ATIVO','JwtCidade','SP',now(),now())`, [tid, `jwtrt-${tid.slice(0, 8)}`]);
const uid = randomUUID(), email = `jwtretest-${uid.slice(0, 6)}@x.test`;
await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'JwtRetest',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [uid, tid, email, hash]);
const login = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'JwtRetest!2026' }) }).then((r) => r.json());
const tokenValido = login?.data?.access_token;
if (!tokenValido) { console.log('Falha ao logar usuário de teste dedicado.', JSON.stringify(login)); process.exit(2); }

const partes = tokenValido.split('.');
const payloadOriginal = JSON.parse(Buffer.from(partes[1], 'base64url').toString());
const payloadForjado = Buffer.from(JSON.stringify({ ...payloadOriginal, role: 'MASTER_ADMIN', tenantId: null })).toString('base64url');
const tokenAdulterado = `${partes[0]}.${payloadForjado}.${partes[2]}`;
const algNoneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
const tokenAlgNone = `${algNoneHeader}.${partes[1]}.`;

const casos = [
  ['token válido real (controle — deve PERSISTIR conectado)', tokenValido],
  ['payload adulterado, assinatura antiga', tokenAdulterado],
  ['alg:none', tokenAlgNone],
  ['string arbitrária', 'isto-nao-e-um-jwt'],
  ['token vazio', ''],
];

const resultados = [];
for (const [nome, token] of casos) resultados.push(await testarToken(nome, token));

console.log('\n=== RESUMO ===');
const controle = resultados[0];
console.log(`Controle (token válido) permaneceu conectado: ${controle.seguiuVivoApos1500ms ? 'SIM (esperado)' : 'NÃO — teste inconclusivo, ambiente pode estar com problema'}`);
for (const r of resultados.slice(1)) {
  console.log(`${r.rejeitado ? '🟢 PROVADO' : '🔴 FALHOU'} — "${r.nome}" é rejeitado pelo gateway`);
}
await db.query('DELETE FROM users WHERE id=$1', [uid]);
await db.query('DELETE FROM tenants WHERE id=$1', [tid]);
await db.end();
process.exit(resultados.slice(1).every((r) => r.rejeitado) ? 0 : 1);
