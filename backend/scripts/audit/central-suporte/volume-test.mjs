// Gate Final — volume: gera N tickets reais (mesmas colunas/constraints da
// tabela, distribuídos entre tenants/status/categorias/prioridades/datas)
// via INSERT em lote (não via API — o ponto aqui é testar a query de leitura
// sob volume, não a criação individual), depois mede as queries reais que
// Dashboard/Relatórios/listagem usam, com EXPLAIN ANALYZE.
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const { Client } = require('pg');
const { randomUUID } = await import('node:crypto');

const N = Number(process.argv[2] || 10000);
const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
await db.connect();

const tenants = [];
for (let i = 0; i < 5; i++) {
  const tid = randomUUID();
  await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`,
    [tid, `VOL-${i}-${tid.slice(0,6)}`, `vol-${i}-${tid.slice(0,6)}`, `${tid.slice(0,6)}@x.test`, `VOLCidade-${i}-${tid.slice(0,6)}`]);
  tenants.push(tid);
}
const userId = randomUUID();

console.log(`Gerando ${N} tickets via INSERT em lote (5 tenants)...`);
const t0 = Date.now();
const CATEGORIAS = ['OPERACIONAL','FINANCEIRO','TECNICO','JURIDICO','MARKETING','OUTRO'];
const PRIORIDADES = ['BAIXA','MEDIA','ALTA','URGENTE','CRITICA'];
const STATUSES = ['ABERTO','EM_ATENDIMENTO','AGUARDANDO_CLIENTE','RESOLVIDO','FECHADO'];

const BATCH = 2000;
for (let offset = 0; offset < N; offset += BATCH) {
  const tamanho = Math.min(BATCH, N - offset);
  const values = [];
  const params = [];
  for (let i = 0; i < tamanho; i++) {
    const idx = offset + i;
    const tenantId = tenants[idx % 5];
    const categoria = CATEGORIAS[idx % CATEGORIAS.length];
    const prioridade = PRIORIDADES[idx % PRIORIDADES.length];
    const status = STATUSES[idx % STATUSES.length];
    const diasAtras = idx % 365;
    const base = params.length;
    values.push(`($${base+1}::uuid,$${base+2}::uuid,$${base+3},'x',$${base+4}::ticket_category_enum,$${base+5}::ticket_priority_enum,$${base+6}::ticket_status_enum,'CHAMADO'::ticket_tipo_enum,$${base+7},now() - ($${base+8} || ' days')::interval, now())`);
    params.push(randomUUID(), tenantId, `Volume ${idx}`, categoria, prioridade, status, `VOL-2026-${String(idx).padStart(6,'0')}`, diasAtras);
  }
  await db.query(
    `INSERT INTO support_tickets (id, tenant_id, subject, description, category, priority, status, tipo, protocolo, created_at, updated_at, opened_by)
     SELECT v.*, $${params.length + 1}::uuid FROM (VALUES ${values.join(',')}) AS v`,
    [...params, userId],
  );
}
console.log(`Inseridos ${N} tickets em ${Date.now() - t0}ms`);

async function medir(nome, sql, params = []) {
  const r = await db.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${sql}`, params);
  const plano = r.rows[0]['QUERY PLAN'][0];
  console.log(`  ${nome}: ${plano['Execution Time'].toFixed(1)}ms | ${plano['Planning Time'].toFixed(1)}ms planning | ${plano.Plan['Node Type']}${plano.Plan['Index Name'] ? ' (' + plano.Plan['Index Name'] + ')' : ' (SEQ SCAN)'}`);
  return plano;
}

console.log('\n=== Queries reais do módulo sob volume ===');
await medir('Listagem completa de 1 tenant (findAll sem filtro)', 'SELECT * FROM support_tickets WHERE tenant_id = $1 ORDER BY created_at DESC', [tenants[0]]);
await medir('Listagem filtrada por status+categoria', `SELECT * FROM support_tickets WHERE tenant_id = $1 AND status = 'ABERTO' AND category = 'TECNICO'`, [tenants[0]]);
await medir('Stats agregados (getStats) — carrega tudo do tenant pra contar em memória', 'SELECT * FROM support_tickets WHERE tenant_id = $1', [tenants[0]]);
await medir('Contagem simples por tenant', 'SELECT count(*) FROM support_tickets WHERE tenant_id = $1', [tenants[0]]);
await medir('Busca por protocolo (like)', `SELECT * FROM support_tickets WHERE protocolo LIKE 'VOL-2026-0001%'`);
await medir('Rede inteira (Matriz, sem filtro de tenant) — pior caso', 'SELECT * FROM support_tickets ORDER BY created_at DESC LIMIT 100');

// Índice existe em tenant_id?
const indices = await db.query(`SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'support_tickets'`);
console.log('\n=== Índices existentes em support_tickets ===');
for (const idx of indices.rows) console.log(`  ${idx.indexname}: ${idx.indexdef}`);

console.log('\nLimpando dados de volume...');
await db.query('DELETE FROM support_tickets WHERE tenant_id = ANY($1)', [tenants]);
await db.query('DELETE FROM tenants WHERE id = ANY($1)', [tenants]);
await db.end();
console.log('OK');
