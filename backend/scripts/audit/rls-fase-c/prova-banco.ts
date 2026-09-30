import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
// ─────────────────────────────────────────────────────────────────────────────
//  RLS Fase C — prova no BANCO, por lote, sem passar pela API.
//
//  Conecta como `techdriver_app` (o papel real da API) e, para CADA tabela do
//  lote, mostra — com o mesmo SET LOCAL que a API aplica (sqlDoContexto):
//
//    1. ANTES (padrão do papel, Fase A): as linhas da franquia B ficam visíveis
//       a quem consulta (N linhas vazando).
//    2. DEPOIS (contexto da franquia A): 0 linhas de B — mesmo com a query sem
//       filtro de tenant (bug de escopo simulado); sem filtro só volta A.
//    3. UPDATE nas linhas de B afeta 0 linhas; mover uma linha de A para B é
//       recusado (WITH CHECK).
//    4. INSERT com o tenant de B é recusado pela policy; com o tenant de A a
//       policy aceita (o erro que sobra é de NOT NULL, não de RLS — o Postgres
//       checa RLS antes das constraints). Vale até para tabela vazia.
//    5. Linha de rede (tenant_id NULL): 'privado' = invisível; 'catalogo' =
//       legível, mas UPDATE afeta 0 e INSERT nulo é recusado.
//    6. Posse: o papel dono (DRIVER/PASSENGER) só vê o próprio perfil.
//    7. SET LOCAL não gruda: após o COMMIT a conexão volta ao padrão.
//
//  Uso (backend/):
//    APP_DB_PASSWORD=... node -r ts-node/register/transpile-only scripts/audit/rls-fase-c/prova-banco.ts <lote>
//  lote: 0 (contextos), 1..7
// ─────────────────────────────────────────────────────────────────────────────
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createRequire } from 'node:module';
import { DataSource } from 'typeorm';
import { rlsStore, sqlDoContexto, ContextoRls } from '../../../src/common/rls/rls-context';
import { instalarRlsNoQueryRunner } from '../../../src/common/rls/rls-query-runner.patch';
import { PoliticaTabela } from '../../../src/database/rls/politicas-rls';

const req = createRequire(path.join(__dirname, '../../../package.json'));
const { Client } = req('pg');
const conn = { host: 'localhost', port: 5434, database: 'techdriver_db', user: 'techdriver_app', password: process.env.APP_DB_PASSWORD };
const lote = process.argv[2];

async function tabelasDoLote(n: string): Promise<PoliticaTabela[]> {
  const migs = fs.readdirSync(path.join(__dirname, '../../../src/database/migrations')).filter((f) => /RlsFaseCLote(\d+)/.test(f));
  const arq = migs.find((f) => new RegExp(`RlsFaseCLote${n}[A-Z]`).test(f));
  if (!arq) throw new Error(`migration do lote ${n} não encontrada`);
  const mod = await import(path.join(__dirname, '../../../src/database/migrations', arq));
  return mod[`LOTE_${n}`];
}

type Resultado = { tabela: string; teste: string; ok: boolean; detalhe?: unknown };
const resultados: Resultado[] = [];
const registrar = (tabela: string, teste: string, ok: boolean, detalhe?: unknown) => {
  resultados.push({ tabela, teste, ok, detalhe });
  console.log(`${ok ? '✅' : '❌'} [${tabela}] ${teste}${detalhe !== undefined ? ` — ${JSON.stringify(detalhe)}` : ''}`);
};

async function main() {
  const db = new Client(conn);
  await db.connect();
  const q = async (sql: string, p: unknown[] = []) => (await db.query(sql, p)).rows;
  const n = async (sql: string, p: unknown[] = []) => Number((await q(sql, p))[0].n);
  const emContexto = async <T>(ctx: ContextoRls, fn: () => Promise<T>): Promise<T> => {
    await q(`BEGIN; ${sqlDoContexto(ctx)}`);
    try { return await fn(); } finally { await q('ROLLBACK'); }
  };
  const erroDe = async (sql: string, p: unknown[] = []): Promise<string> => {
    await q('SAVEPOINT s');
    try { await q(sql, p); await q('RELEASE SAVEPOINT s'); return ''; } catch (e: any) { await q('ROLLBACK TO SAVEPOINT s'); return e.message as string; }
  };
  const RLS = /row-level security/;

  const [{ papel, superuser }] = await q(`SELECT current_user AS papel, (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS superuser`);
  registrar('-', 'conectado como o papel real da API, sem superusuário', papel === 'techdriver_app' && superuser === false, { papel });
  const bypassPadrao = (await q(`SELECT current_setting('app.bypass_rls', true) AS v`))[0].v;
  registrar('-', 'ANTES: padrão do papel continua bypass=on (o corte ainda não foi feito)', bypassPadrao === 'on', { bypassPadrao });
  const ativos: string[] = (await q(`SELECT id FROM tenants WHERE deleted_at IS NULL ORDER BY created_at`)).map((r: any) => r.id);

  const tabelas = lote === '0' ? [] : await tabelasDoLote(lote);
  for (const t of tabelas) {
    const tipoTenant = (await q(`SELECT data_type, is_nullable FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND column_name='tenant_id'`, [t.tabela]))[0];
    const pol = await q(`SELECT policyname, permissive, cmd FROM pg_policies WHERE tablename = $1`, [t.tabela]);
    const [{ rls, force }] = await q(`SELECT relrowsecurity AS rls, relforcerowsecurity AS force FROM pg_class WHERE relname = $1`, [t.tabela]);
    const esperadas = ['rls_tenant_isolation', ...(t.nulo === 'catalogo' ? ['rls_catalogo_leitura'] : []), ...(t.posse || t.posseUsuario ? ['rls_posse'] : []), ...(t.proprioUsuario ? ['rls_proprio_usuario'] : [])].sort();
    registrar(t.tabela, 'RLS + FORCE ligados e as policies esperadas instaladas',
      rls && force && JSON.stringify(pol.map((p: any) => p.policyname).sort()) === JSON.stringify(esperadas), pol.map((p: any) => `${p.policyname}/${p.cmd}`));

    // B = franquia com mais linhas; A = outra franquia (com linhas, se houver).
    const porTenant = await q(`SELECT tenant_id::text AS t, count(*)::int AS c FROM ${t.tabela} WHERE tenant_id IS NOT NULL GROUP BY 1 ORDER BY 2 DESC`);
    const B: string = porTenant[0]?.t ?? ativos[1];
    const A: string = porTenant.find((r: any) => r.t !== B)?.t ?? ativos.find((x) => x !== B)!;
    const totalB = await n(`SELECT count(*) AS n FROM ${t.tabela} WHERE tenant_id::text = $1`, [B]);
    const totalA = await n(`SELECT count(*) AS n FROM ${t.tabela} WHERE tenant_id::text = $1`, [A]);
    const nulas = await n(`SELECT count(*) AS n FROM ${t.tabela} WHERE tenant_id IS NULL`);
    const vistasFaseA = totalB; // o próprio SELECT acima já rodou com o padrão do papel

    await emContexto({ tipo: 'tenant', tenantId: A }, async () => {
      const vistasB = await n(`SELECT count(*) AS n FROM ${t.tabela} WHERE tenant_id::text = $1`, [B]);
      const semFiltro = await n(`SELECT count(*) AS n FROM ${t.tabela}`);
      const nulasVistas = await n(`SELECT count(*) AS n FROM ${t.tabela} WHERE tenant_id IS NULL`);
      registrar(t.tabela, totalB > 0
        ? `leitura cross-tenant: ANTES ${vistasFaseA} linha(s) da franquia B visíveis, DEPOIS ${vistasB}`
        : 'leitura cross-tenant: tabela sem linhas de outra franquia — prova só estrutural (policy + escrita)', vistasB === 0, { antes: vistasFaseA, depois: vistasB });
      const esperadoSemFiltro = totalA + (t.nulo === 'catalogo' ? nulas : 0);
      registrar(t.tabela, 'query SEM filtro de tenant (bug simulado) só devolve a franquia A (+ catálogo de rede)', semFiltro === esperadoSemFiltro, { semFiltro, esperado: esperadoSemFiltro });
      if (tipoTenant.is_nullable === 'YES') {
        const esperadoNulas = t.nulo === 'catalogo' ? nulas : 0;
        registrar(t.tabela, `linha de rede (tenant_id NULL) = '${t.nulo ?? 'privado'}': ${esperadoNulas} de ${nulas} visíveis`, nulasVistas === esperadoNulas, { nulas, vistas: nulasVistas });
        const insNulo = await erroDe(`INSERT INTO ${t.tabela} SELECT (jsonb_populate_record(NULL::${t.tabela}, jsonb_build_object('tenant_id', NULL))).*`);
        registrar(t.tabela, 'INSERT de linha de rede (tenant_id NULL) pela franquia é recusado', RLS.test(insNulo), insNulo.slice(0, 90));
        if (nulas > 0) {
          const updNulo = await db.query(`UPDATE ${t.tabela} SET tenant_id = tenant_id WHERE tenant_id IS NULL`);
          registrar(t.tabela, 'UPDATE em linha de rede pela franquia afeta 0 linhas', updNulo.rowCount === 0, { linhas: updNulo.rowCount });
        }
      }
      const upd = await db.query(`UPDATE ${t.tabela} SET tenant_id = tenant_id WHERE tenant_id::text = $1`, [B]);
      registrar(t.tabela, 'UPDATE nas linhas da franquia B afeta 0 linhas', upd.rowCount === 0, { linhas: upd.rowCount });
      const insB = await erroDe(`INSERT INTO ${t.tabela} SELECT (jsonb_populate_record(NULL::${t.tabela}, jsonb_build_object('tenant_id', $1::text))).*`, [B]);
      registrar(t.tabela, 'INSERT com o tenant da franquia B é recusado pela policy (WITH CHECK)', RLS.test(insB), insB.slice(0, 90));
      const insA = await erroDe(`INSERT INTO ${t.tabela} SELECT (jsonb_populate_record(NULL::${t.tabela}, jsonb_build_object('tenant_id', $1::text))).*`, [A]);
      registrar(t.tabela, 'controle positivo: INSERT com o próprio tenant passa pela policy (sobra só erro de constraint)', !RLS.test(insA), insA.slice(0, 90) || 'inserido (rollback)');
      if (totalA > 0) {
        const mover = await erroDe(`UPDATE ${t.tabela} SET tenant_id = $1 WHERE ctid = (SELECT ctid FROM ${t.tabela} WHERE tenant_id::text = $2 LIMIT 1)`, [B, A]);
        registrar(t.tabela, 'mover uma linha da franquia A para a B é recusado (WITH CHECK)', RLS.test(mover), mover.slice(0, 90));
      }
    });

    if (t.posse) {
      const col = t.posse.coluna;
      const tabelaPerfil = t.posse.papel === 'DRIVER' ? 'motoristas' : 'passageiros';
      // dono = perfil com linha nesta tabela e usuário vinculado; outro = outro perfil do MESMO tenant, com usuário.
      const dono = (await q(`SELECT p.id::text AS perfil, p.user_id::text AS usuario, p.tenant_id::text AS tenant FROM ${t.tabela} x JOIN ${tabelaPerfil} p ON p.id = x.${col} WHERE p.user_id IS NOT NULL LIMIT 1`))[0];
      if (!dono) {
        registrar(t.tabela, `posse (${t.posse.papel}): sem linha com perfil vinculado a usuário — prova só estrutural`, true);
      } else {
        const doDono = await n(`SELECT count(*) AS n FROM ${t.tabela} WHERE ${col} = $1`, [dono.perfil]);
        const outro = (await q(`SELECT user_id::text AS usuario FROM ${tabelaPerfil} WHERE tenant_id::text = $1 AND user_id IS NOT NULL AND id::text <> $2 LIMIT 1`, [dono.tenant, dono.perfil]))[0];
        await emContexto({ tipo: 'posse', tenantId: dono.tenant, userId: dono.usuario, papel: t.posse.papel }, async () => {
          const visto = await n(`SELECT count(*) AS n FROM ${t.tabela}`);
          registrar(t.tabela, `posse: o próprio ${t.posse!.papel} vê só as suas linhas`, visto === doDono, { visto, doDono });
        });
        if (outro) {
          await emContexto({ tipo: 'posse', tenantId: dono.tenant, userId: outro.usuario, papel: t.posse.papel }, async () => {
            const visto = await n(`SELECT count(*) AS n FROM ${t.tabela} WHERE ${col} = $1`, [dono.perfil]);
            const ins = await erroDe(`INSERT INTO ${t.tabela} SELECT (jsonb_populate_record(NULL::${t.tabela}, jsonb_build_object('tenant_id', $1::text, '${col}', $2::text))).*`, [dono.tenant, dono.perfil]);
            registrar(t.tabela, `posse: outro ${t.posse!.papel} da MESMA franquia não lê (ANTES ${doDono}, DEPOIS ${visto}) nem grava em nome do dono`, visto === 0 && RLS.test(ins), { antes: doDono, depois: visto, insert: ins.slice(0, 70) });
          });
        } else {
          registrar(t.tabela, `posse: não há outro ${t.posse.papel} com usuário na franquia — só o controle do dono`, true);
        }
      }
    }
  }

  if (lote === '0') await provasDeContexto(q, n, emContexto, ativos);

  const bypassDepois = (await q(`SELECT current_setting('app.bypass_rls', true) AS v`))[0].v;
  const tenantDepois = (await q(`SELECT current_setting('app.current_tenant', true) AS v`))[0].v;
  registrar('-', 'após o fim da transação a conexão volta ao padrão (SET LOCAL não gruda)', bypassDepois === 'on' && !tenantDepois, { bypassDepois, tenantDepois });
  await db.end();

  // Código REAL do patch via TypeORM, no contexto de uma franquia.
  if (tabelas.length) {
    instalarRlsNoQueryRunner();
    const ds = new DataSource({ type: 'postgres', ...conn, username: conn.user, entities: [], synchronize: false });
    await ds.initialize();
    const t0 = tabelas[0].tabela;
    const [{ t: A }] = await ds.query(`SELECT tenant_id::text AS t FROM ${t0} WHERE tenant_id IS NOT NULL GROUP BY 1 ORDER BY count(*) DESC LIMIT 1`).then((r: any[]) => r.length ? r : [{ t: ativos[0] }]);
    const esperado = Number((await ds.query(`SELECT count(*) AS n FROM ${t0} WHERE tenant_id::text = $1`, [A]))[0].n);
    const r = await rlsStore.run({ tipo: 'tenant', tenantId: A }, async () => ({
      avulsa: Number((await ds.query(`SELECT count(*) AS n FROM ${t0}`))[0].n),
      transacao: await ds.transaction(async (m) => Number((await m.query(`SELECT count(*) AS n FROM ${t0}`))[0].n)),
    }));
    registrar(t0, 'TypeORM (patch real) no contexto da franquia: query avulsa e transação sem filtro → só a franquia', r.avulsa === esperado && r.transacao === esperado, { ...r, esperado });
    await ds.destroy();
  }

  const aprovado = resultados.every((x) => x.ok);
  const saida = path.join(__dirname, `evidencia-banco-lote-${lote}.json`);
  fs.writeFileSync(saida, JSON.stringify({ geradoEm: new Date().toISOString(), lote, aprovado, total: resultados.length, ok: resultados.filter((x) => x.ok).length, resultados }, null, 2));
  console.log(`\n${aprovado ? '🟢 APROVADO' : '🔴 REPROVADO'} — lote ${lote}: ${resultados.filter((x) => x.ok).length}/${resultados.length}`);
  process.exit(aprovado ? 0 : 1);
}

// Lote 0 — os contextos declarados (Matriz, CONTADOR, posse) sobre as tabelas da Fase B.
async function provasDeContexto(
  q: (s: string, p?: unknown[]) => Promise<any[]>,
  n: (s: string, p?: unknown[]) => Promise<number>,
  emContexto: <T>(ctx: ContextoRls, fn: () => Promise<T>) => Promise<T>,
  ativos: string[],
) {
  const total = await n(`SELECT count(*) AS n FROM corridas`);
  await emContexto({ tipo: 'rede', origem: 'prova' }, async () => {
    const v = await n(`SELECT count(*) AS n FROM corridas`);
    const bypass = (await q(`SELECT current_setting('app.bypass_rls') AS v`))[0].v;
    registrar('corridas', 'Matriz (contexto rede): bypass DECLARADO por SET LOCAL — vê a rede inteira', v === total && bypass === 'on', { visto: v, total, bypass });
  });

  // CONTADOR: as franquias vêm dos grants, calculados pelo banco.
  const contador = (await q(`SELECT u.id::text AS id FROM users u WHERE u.role = 'CONTADOR' LIMIT 1`))[0];
  if (contador) {
    const liberadas: string = (await q(`SELECT app_contador_tenants($1) AS t`, [contador.id]))[0].t;
    const lista = liberadas ? liberadas.split(',') : [];
    const esperado = lista.length ? await n(`SELECT count(*) AS n FROM payments WHERE tenant_id::text = ANY($1)`, [lista]) : 0;
    const totalPag = await n(`SELECT count(*) AS n FROM payments`);
    await emContexto({ tipo: 'contador', userId: contador.id, papel: 'CONTADOR' }, async () => {
      const v = await n(`SELECT count(*) AS n FROM payments`);
      const grant = (await q(`SELECT current_setting('app.grant_tenants') AS v`))[0].v;
      registrar('payments', `CONTADOR: só as franquias dos grants (${lista.length}) — ANTES ${totalPag} pagamentos da rede, DEPOIS ${v}`, v === esperado, { antes: totalPag, depois: v, esperado, grant });
      const fora = ativos.find((t) => !lista.includes(t))!;
      const ins = await q('SAVEPOINT s').then(() => q(`INSERT INTO audit_logs (tenant_id, action, resource) VALUES ($1, 'RLS_PROVA', 'rls')`, [fora]).then(() => '', (e: any) => e.message));
      await q('ROLLBACK TO SAVEPOINT s');
      registrar('audit_logs', 'CONTADOR: escrita numa franquia SEM grant é recusada', /row-level security/.test(ins), ins.slice(0, 80));
      if (lista[0]) {
        const ok = await q('SAVEPOINT s2').then(() => q(`INSERT INTO audit_logs (tenant_id, action, resource) VALUES ($1, 'RLS_PROVA', 'rls')`, [lista[0]]).then(() => '', (e: any) => e.message));
        await q('ROLLBACK TO SAVEPOINT s2');
        registrar('audit_logs', 'CONTADOR: controle positivo — escrita na franquia COM grant é aceita', ok === '', ok || 'aceita (rollback)');
      }
    });
    // Sem grant nenhum (usuário comum com papel CONTADOR forjado) → nada.
    await emContexto({ tipo: 'contador', userId: '00000000-0000-4000-8000-000000000000', papel: 'CONTADOR' }, async () => {
      const v = await n(`SELECT count(*) AS n FROM payments`);
      registrar('payments', 'CONTADOR sem grant vigente: o banco não devolve nada (fail-closed)', v === 0, { visto: v });
    });
  } else {
    registrar('payments', 'CONTADOR: nenhum usuário CONTADOR no banco — prova não executada', false);
  }

  // Posse: DRIVER com o tenant do perfil — corridas só da própria franquia.
  const motorista = (await q(`SELECT m.user_id::text AS u, m.tenant_id::text AS t, m.id::text AS id FROM motoristas m JOIN users us ON us.id = m.user_id WHERE us.role = 'DRIVER' LIMIT 1`))[0];
  if (motorista) {
    const daFranquia = await n(`SELECT count(*) AS n FROM corridas WHERE tenant_id::text = $1`, [motorista.t]);
    await emContexto({ tipo: 'posse', tenantId: motorista.t, userId: motorista.u, papel: 'DRIVER' }, async () => {
      const v = await n(`SELECT count(*) AS n FROM corridas`);
      const dono = (await q(`SELECT current_setting('app.current_owner') AS v`))[0].v;
      registrar('corridas', `DRIVER (posse): ANTES ${total} corridas da rede, DEPOIS ${v} (só a própria franquia); perfil resolvido pelo banco`, v === daFranquia && dono.split(',').includes(motorista.id), { antes: total, depois: v, daFranquia, dono });
    });
  }
}

main().catch((e) => { console.error(e); process.exit(2); });
