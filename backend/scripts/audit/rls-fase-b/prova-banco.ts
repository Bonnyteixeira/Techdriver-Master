import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
// ─────────────────────────────────────────────────────────────────────────────
//  RLS Fase B — prova no BANCO, sem passar pela API.
//
//  Conecta como `techdriver_app` (o papel real da API) e mostra:
//    1. Fase A (padrão do papel): enxerga linhas de outra franquia.
//    2. Com o contexto que a API agora aplica num request de franquia
//       (SET LOCAL bypass=off + tenant), o PRÓPRIO Postgres recusa ler,
//       alterar ou inserir linha de outra franquia — mesmo com a query
//       "esquecendo" o filtro de tenant (simula um bug de escopo na app).
//    3. SET LOCAL não vaza: depois do COMMIT a mesma conexão volta ao padrão.
//    4. O código REAL do patch (rls-query-runner.patch.ts) via TypeORM:
//       dataSource.query e transação sem filtro de tenant só veem a franquia A.
//
//  Uso (backend/): APP_DB_PASSWORD=... node -r ts-node/register/transpile-only scripts/audit/rls-fase-b/prova-banco.ts
// ─────────────────────────────────────────────────────────────────────────────
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createRequire } from 'node:module';
import { DataSource } from 'typeorm';
import { rlsStore, SQL_TENANT_LOCAL } from '../../../src/common/rls/rls-context';
import { instalarRlsNoQueryRunner } from '../../../src/common/rls/rls-query-runner.patch';

const req = createRequire(path.join(__dirname, '../../../package.json'));
const { Client } = req('pg');
const conn = { host: 'localhost', port: 5434, database: 'techdriver_db', user: 'techdriver_app', password: process.env.APP_DB_PASSWORD };

const resultados: Array<{ teste: string; ok: boolean; detalhe?: unknown }> = [];
const registrar = (teste: string, ok: boolean, detalhe?: unknown) => {
  resultados.push({ teste, ok, detalhe });
  console.log(`${ok ? '✅' : '❌'} ${teste}${detalhe !== undefined ? ` — ${JSON.stringify(detalhe)}` : ''}`);
};

async function main() {
  const db = new Client(conn);
  await db.connect();
  const q = async (sql: string, p: unknown[] = []) => (await db.query(sql, p)).rows;
  const n = async (sql: string, p: unknown[] = []) => Number((await q(sql, p))[0].n);

  const [{ papel, superuser }] = await q(`SELECT current_user AS papel, (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS superuser`);
  registrar('conectado como o papel real da API, sem superusuário', papel === 'techdriver_app' && superuser === false, { papel });

  // Duas franquias com corridas
  const tenants = await q(`SELECT tenant_id FROM corridas GROUP BY tenant_id HAVING count(*) > 0 ORDER BY count(*) DESC LIMIT 2`);
  const [A, B] = tenants.map((t: any) => t.tenant_id);
  const totalA = await n(`SELECT count(*) AS n FROM corridas WHERE tenant_id = $1`, [A]);
  const totalB = await n(`SELECT count(*) AS n FROM corridas WHERE tenant_id = $1`, [B]);

  // 1. Fase A
  const bypassPadrao = (await q(`SELECT current_setting('app.bypass_rls', true) AS v`))[0].v;
  const vistasFaseA = await n(`SELECT count(*) AS n FROM corridas WHERE tenant_id = $1`, [B]);
  // Franquia (≠ A) que tem pagamentos — para o teste de payments não passar trivialmente.
  const [{ tenant_id: C }] = await q(`SELECT tenant_id FROM payments WHERE tenant_id <> $1 GROUP BY tenant_id ORDER BY count(*) DESC LIMIT 1`, [A]);
  const pagamentosCFaseA = await n(`SELECT count(*) AS n FROM payments WHERE tenant_id = $1`, [C]);
  registrar('ANTES (Fase A): padrão do papel é bypass=on e a franquia B fica visível', bypassPadrao === 'on' && vistasFaseA === totalB, { bypassPadrao, corridasDeB: vistasFaseA });

  // 2. Contexto de um request da franquia A
  await q('BEGIN');
  await q(SQL_TENANT_LOCAL, [A]);
  const vistasB = await n(`SELECT count(*) AS n FROM corridas WHERE tenant_id = $1`, [B]);
  const semFiltro = await n(`SELECT count(*) AS n FROM corridas`);
  const pagamentosC = await n(`SELECT count(*) AS n FROM payments WHERE tenant_id = $1`, [C]);
  const updB = await db.query(`UPDATE corridas SET updated_at = updated_at WHERE tenant_id = $1`, [B]);
  registrar('DEPOIS (Fase B): request da franquia A NÃO lê corridas da franquia B', vistasB === 0, { corridasDeB: vistasB });
  registrar('query SEM filtro de tenant (bug simulado) só devolve a franquia A', semFiltro === totalA, { semFiltro, totalA });
  registrar('UPDATE em linhas da franquia B afeta 0 linhas', updB.rowCount === 0, { linhas: updB.rowCount });
  registrar('payments de outra franquia: visíveis na Fase A, invisíveis na Fase B', pagamentosCFaseA > 0 && pagamentosC === 0, { faseA: pagamentosCFaseA, faseB: pagamentosC });
  await q('SAVEPOINT antes_insert');
  let erroInsert = '';
  try {
    await q(`INSERT INTO audit_logs (tenant_id, action, resource) VALUES ($1, 'RLS_PROVA_CROSS_TENANT', 'rls')`, [B]);
  } catch (e: any) { erroInsert = e.message; }
  await q('ROLLBACK TO SAVEPOINT antes_insert');
  registrar('INSERT de linha da franquia B é recusado pelo Postgres (WITH CHECK)', /row-level security/.test(erroInsert), erroInsert);
  await q('COMMIT');

  // Tenant vazio (papel travado sem tenant) → nada
  await q('BEGIN');
  await q(SQL_TENANT_LOCAL, ['']);
  const semTenant = await n(`SELECT count(*) AS n FROM corridas`);
  await q('COMMIT');
  registrar('papel de franquia sem tenant vinculado: o banco não devolve nenhuma corrida (fail-closed)', semTenant === 0, { corridas: semTenant });

  // 3. SET LOCAL não vaza
  const bypassDepois = (await q(`SELECT current_setting('app.bypass_rls', true) AS v`))[0].v;
  const tenantDepois = (await q(`SELECT current_setting('app.current_tenant', true) AS v`))[0].v;
  registrar('após o COMMIT a conexão volta ao padrão (SET LOCAL não gruda na conexão)', bypassDepois === 'on' && !tenantDepois, { bypassDepois, tenantDepois });
  await db.end();

  // 4. Código real do patch via TypeORM
  instalarRlsNoQueryRunner();
  const ds = new DataSource({ type: 'postgres', ...conn, username: conn.user, entities: [], synchronize: false });
  await ds.initialize();
  const total = Number((await ds.query(`SELECT count(*) AS n FROM corridas`))[0].n);
  const noContexto = await rlsStore.run({ tenantId: A }, async () => {
    const avulsa = Number((await ds.query(`SELECT count(*) AS n FROM corridas`))[0].n);
    const deB = Number((await ds.query(`SELECT count(*) AS n FROM corridas WHERE tenant_id = $1`, [B]))[0].n);
    const emTransacao = await ds.transaction(async (m) => Number((await m.query(`SELECT count(*) AS n FROM corridas`))[0].n));
    return { avulsa, deB, emTransacao };
  });
  registrar('TypeORM sem contexto (Matriz/job): vê a rede inteira, como antes', total >= totalA + totalB, { total });
  registrar('TypeORM no contexto da franquia A: dataSource.query sem filtro → só A', noContexto.avulsa === totalA && noContexto.deB === 0, noContexto);
  registrar('TypeORM no contexto da franquia A: transação da aplicação → só A', noContexto.emTransacao === totalA, noContexto);
  await ds.destroy();

  const aprovado = resultados.every((r) => r.ok);
  const saida = path.join(__dirname, `evidencia-banco.json`);
  fs.writeFileSync(saida, JSON.stringify({ geradoEm: new Date().toISOString(), tenantA: A, tenantB: B, aprovado, resultados }, null, 2));
  console.log(`\n${aprovado ? '🟢 APROVADO' : '🔴 REPROVADO'} — ${resultados.filter((r) => r.ok).length}/${resultados.length}`);
  process.exit(aprovado ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(2); });
