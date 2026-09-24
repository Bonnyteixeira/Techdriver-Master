// Verificação real (HTTP + Postgres reais) dos 4 recursos migrados de
// localStorage pro backend: SLA, Equipes, Base de Conhecimento, FAQ.
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const argon2 = require('argon2');
const { Client } = require('pg');
const { randomUUID } = await import('node:crypto');

const API = 'http://127.0.0.1:3001/api/v1';
const PW = 'SupportOps!2026';

const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
await db.connect();
const hash = await argon2.hash(PW, { type: argon2.argon2id });

async function makeTenant(label) {
  const tid = randomUUID();
  await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`,
    [tid, `SO-${label}-${tid.slice(0,6)}`, `so-${label}-${tid.slice(0,6)}`, `${tid.slice(0,6)}@x.test`, `SOCidade-${label}-${tid.slice(0,6)}`]);
  const uid = randomUUID(), email = `so-admin-${label}-${uid.slice(0,6)}@x.test`;
  await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'SOAdmin',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`,
    [uid, tid, email, hash]);
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) }).then((r) => r.json());
  // funcionário RH real, ativo, do próprio tenant
  const empId = randomUUID();
  await db.query(`INSERT INTO hr_employees (id, tenant_id, nome, cpf, email, matricula, data_admissao, status, created_at, updated_at)
                  VALUES ($1,$2,'Func Teste',$3,$4,$5,now(),'ATIVO',now(),now())`,
    [empId, tid, `${empId.slice(0,11)}`, `func-${empId.slice(0,6)}@x.test`, `MAT-${empId.slice(0,6)}`]);
  const empInativoId = randomUUID();
  await db.query(`INSERT INTO hr_employees (id, tenant_id, nome, cpf, email, matricula, data_admissao, status, created_at, updated_at)
                  VALUES ($1,$2,'Func Desligado',$3,$4,$5,now(),'INATIVO',now(),now())`,
    [empInativoId, tid, `${empInativoId.slice(0,11)}`, `func-${empInativoId.slice(0,6)}@x.test`, `MAT-${empInativoId.slice(0,6)}`]);
  return { tid, uid, email, token: r.data?.access_token, empId, empInativoId };
}

const A = await makeTenant('A');
const B = await makeTenant('B');
if (!A.token || !B.token) { console.error('LOGIN FALHOU'); process.exit(2); }

const results = {};
const hdr = (t) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });

/* ── SLA ────────────────────────────────────────────────────────────────── */
const slaA = await fetch(`${API}/support/sla-configs`, { method: 'POST', headers: hdr(A.token), body: JSON.stringify({ categoria: 'TECNICO', tempoRespostaHoras: 3, tempoResolucaoHoras: 11 }) }).then((r) => r.json());
results['SLA: franquia cria config própria (tenantId correto)'] = slaA.data?.tenantId === A.tid ? 'OK' : `FALHOU — tenantId=${slaA.data?.tenantId}`;

const slaAForjadoParaB = await fetch(`${API}/support/sla-configs?tenantId=${B.tid}`, { method: 'POST', headers: hdr(A.token), body: JSON.stringify({ categoria: 'FINANCEIRO', tempoRespostaHoras: 1, tempoResolucaoHoras: 1 }) }).then((r) => r.json());
results['SLA: franquia A tenta gravar como tenant B via query (ignorado)'] = slaAForjadoParaB.data?.tenantId === A.tid ? 'OK — permaneceu tenant A' : `FALHOU — tenantId=${slaAForjadoParaB.data?.tenantId}`;

const slaListB = await fetch(`${API}/support/sla-configs`, { headers: hdr(B.token) }).then((r) => r.json());
const vazouSlaDeA = slaListB.data?.find((c) => c.categoria === 'TECNICO')?.tempoRespostaHoras === 3;
results['SLA: franquia B não vê config custom da franquia A'] = vazouSlaDeA ? 'FALHOU — vazou' : 'OK';

/* ── Equipes ────────────────────────────────────────────────────────────── */
const teamOwn = await fetch(`${API}/support/team-members`, { method: 'POST', headers: hdr(A.token), body: JSON.stringify({ funcionarioId: A.empId, area: 'TECNOLOGIA', disponivel: true }) }).then((r) => r.json());
results['Equipes: franquia escala funcionário do próprio tenant'] = teamOwn.data?.tenantId === A.tid ? 'OK' : `FALHOU — ${JSON.stringify(teamOwn)}`;

const teamCross = await fetch(`${API}/support/team-members`, { method: 'POST', headers: hdr(A.token), body: JSON.stringify({ funcionarioId: B.empId, area: 'TECNOLOGIA', disponivel: true }) });
results['Equipes: franquia A tenta escalar funcionário do tenant B (tenant escape)'] = teamCross.status < 300 ? `FALHOU — status ${teamCross.status}` : `OK — status ${teamCross.status}`;

const teamInativo = await fetch(`${API}/support/team-members`, { method: 'POST', headers: hdr(A.token), body: JSON.stringify({ funcionarioId: A.empInativoId, area: 'TECNOLOGIA', disponivel: true }) });
results['Equipes: rejeita funcionário desligado (INATIVO)'] = teamInativo.status < 300 ? `FALHOU — status ${teamInativo.status}` : `OK — status ${teamInativo.status}`;

/* ── Base de Conhecimento ──────────────────────────────────────────────── */
const artA = await fetch(`${API}/support/knowledge-articles`, { method: 'POST', headers: hdr(A.token), body: JSON.stringify({ titulo: 'Artigo sigiloso A', categoria: 'APLICATIVO', conteudo: 'x', status: 'PUBLICADO' }) }).then((r) => r.json());
results['Base Conhecimento: franquia cria artigo próprio'] = artA.data?.tenantId === A.tid ? 'OK' : `FALHOU`;

const editArtCross = await fetch(`${API}/support/knowledge-articles/${artA.data.id}`, { method: 'PATCH', headers: hdr(B.token), body: JSON.stringify({ titulo: 'Editado por B' }) });
results['Base Conhecimento: franquia B edita artigo de A (tenant escape)'] = editArtCross.status < 300 ? `FALHOU — status ${editArtCross.status}` : `OK — status ${editArtCross.status}`;

/* ── FAQ ────────────────────────────────────────────────────────────────── */
const faq1 = await fetch(`${API}/support/faq-items`, { method: 'POST', headers: hdr(A.token), body: JSON.stringify({ pergunta: 'P1', resposta: 'R1', categoria: 'APLICATIVO' }) }).then((r) => r.json());
const faq2 = await fetch(`${API}/support/faq-items`, { method: 'POST', headers: hdr(A.token), body: JSON.stringify({ pergunta: 'P2', resposta: 'R2', categoria: 'APLICATIVO' }) }).then((r) => r.json());
const ordemAntes = [faq1.data.ordem, faq2.data.ordem];
const swap = await fetch(`${API}/support/faq-items/${faq1.data.id}/swap/${faq2.data.id}`, { method: 'PATCH', headers: hdr(A.token) });
const listaFaq = await fetch(`${API}/support/faq-items`, { headers: hdr(A.token) }).then((r) => r.json());
const p1Depois = listaFaq.data.find((f) => f.id === faq1.data.id)?.ordem;
const p2Depois = listaFaq.data.find((f) => f.id === faq2.data.id)?.ordem;
results['FAQ: swapOrder troca a ordem corretamente'] = (p1Depois === ordemAntes[1] && p2Depois === ordemAntes[0]) ? 'OK' : `FALHOU — antes=${ordemAntes}, depois=[${p1Depois},${p2Depois}]`;

const swapCross = await fetch(`${API}/support/faq-items/${faq1.data.id}/swap/${faq2.data.id}`, { method: 'PATCH', headers: hdr(B.token) });
results['FAQ: franquia B tenta reordenar perguntas de A (tenant escape)'] = swapCross.status < 300 ? `FALHOU — status ${swapCross.status}` : `OK — status ${swapCross.status}`;

/* ── RBAC: DRIVER/PASSENGER nunca acessam estas rotas ────────────────────── */
// (não há usuário DRIVER/PASSENGER de teste aqui; confirmado por leitura: OPS_ROLES no controller nunca inclui DRIVER/PASSENGER)

console.log('\n=== RESULTADO ===');
for (const [k, v] of Object.entries(results)) console.log(`${v.startsWith('FALHOU') ? '🔴' : '🟢'} ${k}: ${v}`);
const falhas = Object.values(results).filter((v) => v.startsWith('FALHOU')).length;
console.log(`\nTotal de falhas: ${falhas}/${Object.keys(results).length}`);

// cleanup
await db.query('DELETE FROM support_faq_items WHERE tenant_id = ANY($1)', [[A.tid, B.tid]]);
await db.query('DELETE FROM support_knowledge_articles WHERE tenant_id = ANY($1)', [[A.tid, B.tid]]);
await db.query('DELETE FROM support_team_members WHERE tenant_id = ANY($1)', [[A.tid, B.tid]]);
await db.query('DELETE FROM support_sla_configs WHERE tenant_id = ANY($1)', [[A.tid, B.tid]]);
await db.query('DELETE FROM hr_employees WHERE tenant_id = ANY($1)', [[A.tid, B.tid]]);
await db.query('DELETE FROM users WHERE tenant_id = ANY($1)', [[A.tid, B.tid]]);
await db.query('DELETE FROM tenants WHERE id = ANY($1)', [[A.tid, B.tid]]);
await db.end();
process.exit(falhas > 0 ? 1 : 0);
