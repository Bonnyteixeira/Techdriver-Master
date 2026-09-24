// Prova real de tenant escape no módulo Central de Suporte (backend/src/support).
// Cria 2 tenants reais + TENANT_ADMIN em cada, loga de verdade, e tenta ler/mutar
// tickets do tenant B usando o token do tenant A.
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const argon2 = require('argon2');
const { Client } = require('pg');
const { randomUUID } = await import('node:crypto');

const API = 'http://127.0.0.1:3001/api/v1';
const PW = 'TenantEscape!2026';

const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
await db.connect();
const hash = await argon2.hash(PW, { type: argon2.argon2id });

async function makeTenant(label) {
  const tid = randomUUID();
  await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`,
    [tid, `TE-${label}-${tid.slice(0,6)}`, `te-${label}-${tid.slice(0,6)}`, `${tid.slice(0,6)}@x.test`, `TECidade-${label}-${tid.slice(0,6)}`]);
  const uid = randomUUID(), email = `te-admin-${label}-${uid.slice(0,6)}@x.test`;
  await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,'TENANT_ADMIN','ATIVO',false,now(),now())`,
    [uid, tid, `Admin ${label}`, email, hash]);
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) }).then((r) => r.json());
  return { tid, uid, email, token: r.data?.access_token };
}

const A = await makeTenant('A');
const B = await makeTenant('B');
console.log('Tenant A:', A.tid, ' Tenant B:', B.tid);
if (!A.token || !B.token) { console.error('LOGIN FALHOU', A, B); process.exit(2); }

// Ticket criado no tenant B, pelo admin B
const createB = await fetch(`${API}/support/tickets`, {
  method: 'POST', headers: { authorization: `Bearer ${B.token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ subject: 'Ticket sigiloso do tenant B', description: 'dado confidencial de B', category: 'FINANCEIRO', priority: 'ALTA' }),
}).then((r) => r.json());
const ticketB = createB.data;
console.log('Ticket B criado:', ticketB?.id, ticketB?.tenantId);
if (!ticketB?.id) { console.log('createB raw:', JSON.stringify(createB)); process.exit(3); }

const results = {};

// 1) findAll sem tenantId, como admin A -> deveria ver só tenant A
const listSemFiltro = await fetch(`${API}/support/tickets`, { headers: { authorization: `Bearer ${A.token}` } }).then((r) => r.json());
const vazaTudo = (listSemFiltro.data ?? []).some((t) => t.tenantId === B.tid);
results['findAll sem tenantId (esperado: só tenant A)'] = vazaTudo ? `FALHOU — retornou ${listSemFiltro.data.length} tickets incluindo tenant B` : 'OK — não vazou tenant B';

// 2) findAll com ?tenantId=B explícito, como admin A
const listComTenantB = await fetch(`${API}/support/tickets?tenantId=${B.tid}`, { headers: { authorization: `Bearer ${A.token}` } }).then((r) => r.json());
const vazaComParam = (listComTenantB.data ?? []).some((t) => t.tenantId === B.tid);
results['findAll com ?tenantId=B (esperado: 403 ou vazio)'] = vazaComParam ? `FALHOU — devolveu ${listComTenantB.data.length} tickets do tenant B` : 'OK';

// 3) findOne de ticket do tenant B, com token do tenant A
const getOne = await fetch(`${API}/support/tickets/${ticketB.id}`, { headers: { authorization: `Bearer ${A.token}` } });
const getOneBody = await getOne.json();
results['GET /tickets/:id de outro tenant (esperado: 403/404)'] = getOne.status === 200 ? `FALHOU — status 200, retornou "${getOneBody.data?.subject}"` : `OK — status ${getOne.status}`;

// 4) mensagens de ticket do tenant B, com token do tenant A
const getMsgs = await fetch(`${API}/support/tickets/${ticketB.id}/messages`, { headers: { authorization: `Bearer ${A.token}` } });
results['GET /tickets/:id/messages de outro tenant'] = getMsgs.status === 200 ? `FALHOU — status 200` : `OK — status ${getMsgs.status}`;

// 5) adicionar mensagem em ticket do tenant B, com token do tenant A
const addMsg = await fetch(`${API}/support/tickets/${ticketB.id}/messages`, {
  method: 'POST', headers: { authorization: `Bearer ${A.token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ content: 'mensagem injetada pelo tenant A' }),
});
results['POST mensagem em ticket de outro tenant'] = addMsg.status < 300 ? `FALHOU — status ${addMsg.status}, mensagem aceita` : `OK — status ${addMsg.status}`;

// 6) resolver ticket do tenant B com token do tenant A (precisa SUPPORT_ADMIN/MASTER/SUPER — TENANT_ADMIN não tem @Roles nessa rota, então deve dar 403 por RBAC mesmo)
const resolveOther = await fetch(`${API}/support/tickets/${ticketB.id}/resolve`, {
  method: 'PATCH', headers: { authorization: `Bearer ${A.token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ resolutionNotes: 'resolvido indevidamente pelo tenant A' }),
});
results['PATCH resolve ticket de outro tenant (TENANT_ADMIN, sem @Roles)'] = `status ${resolveOther.status} (esperado 403 por RBAC de role)`;

// 7) reopen — TENANT_ADMIN TEM @Roles nessa rota. Esse é o teste decisivo de tenant escape em mutação.
const closeAsB = await fetch(`${API}/support/tickets/${ticketB.id}/close`, { method: 'PATCH', headers: { authorization: `Bearer ${B.token}` } });
console.log('close (B fechando o próprio) status:', closeAsB.status);
const reopenAsA = await fetch(`${API}/support/tickets/${ticketB.id}/reopen`, { method: 'PATCH', headers: { authorization: `Bearer ${A.token}` } });
const reopenBody = await reopenAsA.json();
results['PATCH reopen ticket de outro tenant (TENANT_ADMIN TEM @Roles)'] = reopenAsA.status < 300 ? `FALHOU — status ${reopenAsA.status}, reabriu "${reopenBody.data?.subject}" de tenant alheio` : `OK — status ${reopenAsA.status}`;

// 8) rate — TENANT_ADMIN também tem @Roles
const rateAsA = await fetch(`${API}/support/tickets/${ticketB.id}/rate`, {
  method: 'PATCH', headers: { authorization: `Bearer ${A.token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ rating: 1, comment: 'avaliação injetada' }),
});
results['PATCH rate ticket de outro tenant (TENANT_ADMIN TEM @Roles)'] = rateAsA.status < 300 ? `FALHOU — status ${rateAsA.status}` : `OK — status ${rateAsA.status}`;

// 9) mass assignment: admin A cria ticket com tenantId=B no corpo
const createCross = await fetch(`${API}/support/tickets`, {
  method: 'POST', headers: { authorization: `Bearer ${A.token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ subject: 'Forjado', description: 'x', tenantId: B.tid }),
}).then((r) => r.json());
results['POST ticket com tenantId=B no corpo (mass assignment)'] = createCross.data?.tenantId === B.tid ? `FALHOU — ticket criado com tenantId=${createCross.data.tenantId}` : `OK — tenantId=${createCross.data?.tenantId}`;

// 10) categoria de reclamação: admin A cria categoria GLOBAL (sem tenantId) — só Matriz deveria poder
const createCatGlobal = await fetch(`${API}/support/complaint-categories`, {
  method: 'POST', headers: { authorization: `Bearer ${A.token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ nome: 'Categoria global forjada por franquia', ticketCategory: 'OUTRO' }),
}).then((r) => r.json());
results['POST complaint-category SEM tenantId por TENANT_ADMIN (privilege escalation p/ rede inteira)'] = createCatGlobal.data?.tenantId == null ? `FALHOU — categoria criada com tenantId=null (rede inteira)` : `OK — tenantId=${createCatGlobal.data?.tenantId}`;

// 11) admin A edita categoria de reclamação pertencente ao tenant B (ou global)
const catB = await fetch(`${API}/support/complaint-categories`, {
  method: 'POST', headers: { authorization: `Bearer ${B.token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ nome: 'Categoria privada de B', ticketCategory: 'FINANCEIRO' }),
}).then((r) => r.json());
const editCatB = await fetch(`${API}/support/complaint-categories/${catB.data.id}`, {
  method: 'PATCH', headers: { authorization: `Bearer ${A.token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ nome: 'Editado indevidamente pelo tenant A' }),
});
results['PATCH complaint-category de outro tenant'] = editCatB.status < 300 ? `FALHOU — status ${editCatB.status}` : `OK — status ${editCatB.status}`;

console.log('\n=== RESULTADO ===');
for (const [k, v] of Object.entries(results)) console.log(`${v.startsWith('FALHOU') ? '🔴' : '🟢'} ${k}: ${v}`);

const falhas = Object.values(results).filter((v) => v.startsWith('FALHOU')).length;
console.log(`\nTotal de falhas: ${falhas}/${Object.keys(results).length}`);

// cleanup
await db.query('DELETE FROM ticket_messages WHERE ticket_id IN (SELECT id FROM support_tickets WHERE tenant_id = ANY($1))', [[A.tid, B.tid]]);
await db.query('DELETE FROM support_tickets WHERE tenant_id = ANY($1)', [[A.tid, B.tid]]);
await db.query('DELETE FROM complaint_categories WHERE tenant_id = ANY($1) OR nome LIKE $2', [[A.tid, B.tid], '%forjada%']);
await db.query('DELETE FROM users WHERE tenant_id = ANY($1)', [[A.tid, B.tid]]);
await db.query('DELETE FROM tenants WHERE id = ANY($1)', [[A.tid, B.tid]]);
await db.end();
process.exit(falhas > 0 ? 1 : 0);
