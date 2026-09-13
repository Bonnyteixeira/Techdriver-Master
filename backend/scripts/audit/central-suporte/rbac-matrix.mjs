// Gate Final — matriz RBAC literal via HTTP real, usando a fixture de 5
// tenants + todos os papéis. Cobre as 8 rotas GET (leitura, seguras/idempotentes)
// de support.controller.ts + support-ops.controller.ts, contra TODOS os papéis.
import fs from 'node:fs';
const fixture = JSON.parse(fs.readFileSync(new URL('./fixture.json', import.meta.url)));
const API = 'http://127.0.0.1:3001/api/v1';

const ROTAS = [
  { nome: 'GET /support/tickets', url: () => '/support/tickets' },
  { nome: 'GET /support/tickets/stats', url: () => '/support/tickets/stats' },
  { nome: 'GET /support/complaint-categories', url: () => '/support/complaint-categories' },
  { nome: 'GET /support/lost-item-categories', url: () => '/support/lost-item-categories' },
  { nome: 'GET /support/sla-configs', url: () => '/support/sla-configs' },
  { nome: 'GET /support/team-members', url: () => '/support/team-members' },
  { nome: 'GET /support/knowledge-articles', url: () => '/support/knowledge-articles' },
  { nome: 'GET /support/faq-items', url: () => '/support/faq-items' },
];

const A = fixture.tenants[0];
const B = fixture.tenants[1];

const PAPEIS = [
  ...fixture.globals.map((g) => ({ label: `${g.role} (global)`, token: g.token, esperado: 'permitido' })),
  { label: 'TENANT_ADMIN (tenant A)', token: A.tenantAdmin.token, esperado: 'permitido-proprio' },
  { label: 'MANAGER (tenant A)', token: A.manager.token, esperado: 'permitido-proprio' },
  { label: 'FRANCHISEE (tenant A)', token: A.franchisee.token, esperado: 'variavel' },
  { label: 'DRIVER (tenant A)', token: A.driver.token, esperado: 'bloqueado' },
  { label: 'PASSENGER (tenant A)', token: A.passenger.token, esperado: 'bloqueado' },
];

const linhas = [];
for (const rota of ROTAS) {
  for (const papel of PAPEIS) {
    const r = await fetch(`${API}${rota.url()}`, { headers: { authorization: `Bearer ${papel.token}` } });
    linhas.push({ rota: rota.nome, papel: papel.label, status: r.status, esperado: papel.esperado });
  }
}

// Franquia A tentando ler dados escopados de B via query — não deve vazar
const crossTests = [];
for (const rota of ['/support/tickets', '/support/complaint-categories', '/support/sla-configs', '/support/knowledge-articles']) {
  const r = await fetch(`${API}${rota}?tenantId=${B.tid}`, { headers: { authorization: `Bearer ${A.tenantAdmin.token}` } }).then((r) => r.json());
  const vazouIdDeB = JSON.stringify(r.data ?? []).includes(B.tid);
  crossTests.push({ rota, vazou: vazouIdDeB });
}

console.log('\n=== MATRIZ RBAC (status HTTP) ===');
console.log('rota'.padEnd(38), PAPEIS.map((p) => p.label.padEnd(24)).join(''));
for (const rota of ROTAS) {
  const cols = PAPEIS.map((p) => String(linhas.find((l) => l.rota === rota.nome && l.papel === p.label).status).padEnd(24));
  console.log(rota.nome.padEnd(38), cols.join(''));
}

console.log('\n=== Vazamento cross-tenant via ?tenantId= forjado (franquia A pedindo B) ===');
for (const t of crossTests) console.log(`${t.vazou ? '🔴 FALHOU' : '🟢 OK'} ${t.rota}`);

// Regra de aprovação: DRIVER/PASSENGER sempre 401/403 em toda rota admin; nenhum cross-tenant vazamento
const driverPassengerOk = linhas.filter((l) => l.papel.startsWith('DRIVER') || l.papel.startsWith('PASSENGER')).every((l) => l.status === 401 || l.status === 403);
const semVazamento = crossTests.every((t) => !t.vazou);
console.log(`\nDRIVER/PASSENGER sempre bloqueados em rotas admin: ${driverPassengerOk ? '🟢 SIM' : '🔴 NÃO'}`);
console.log(`Nenhum vazamento cross-tenant via query forjada: ${semVazamento ? '🟢 SIM' : '🔴 NÃO'}`);

fs.writeFileSync(new URL('./rbac-matrix-result.json', import.meta.url), JSON.stringify({ linhas, crossTests }, null, 2));
process.exit((driverPassengerOk && semVazamento) ? 0 : 1);
