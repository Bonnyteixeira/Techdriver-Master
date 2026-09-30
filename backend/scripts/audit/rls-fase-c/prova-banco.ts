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
    const esperadas = ['rls_tenant_isolation', ...(t.nulo === 'catalogo' ? ['rls_catalogo_leitura'] : []), ...(t.posse || t.posseUsuario || t.posseDeUsuario ? ['rls_posse'] : []), ...(t.proprioUsuario ? ['rls_proprio_usuario'] : []), ...(t.proprioUsuarioAtualiza ? ['rls_proprio_usuario_escrita'] : []), ...(t.participacao ? ['rls_participacao_escrita', 'rls_participacao_leitura'] : []), ...(t.vinculoLeitura ? ['rls_vinculo_leitura'] : [])].sort();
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

    if (t.posseUsuario) {
      // Dois passageiros com conta na mesma franquia + o motorista dela.
      const [p1, p2] = await q(`SELECT u.id::text AS id, u.tenant_id::text AS tenant FROM users u WHERE u.role = 'PASSENGER' AND u.tenant_id = (
        SELECT tenant_id FROM users WHERE role = 'PASSENGER' AND tenant_id IS NOT NULL GROUP BY 1 ORDER BY count(*) DESC LIMIT 1) ORDER BY u.id LIMIT 2`);
      const motoristasDaFranquia = await n(`SELECT count(*) AS n FROM users WHERE role = 'DRIVER' AND tenant_id::text = $1`, [p1.tenant]);
      const passageirosDaFranquia = await n(`SELECT count(*) AS n FROM users WHERE role = 'PASSENGER' AND tenant_id::text = $1`, [p1.tenant]);
      await emContexto({ tipo: 'posse', tenantId: p1.tenant, userId: p1.id, papel: 'PASSENGER' }, async () => {
        const passageiros = await n(`SELECT count(*) AS n FROM users WHERE role = 'PASSENGER'`);
        const outro = p2 ? await n(`SELECT count(*) AS n FROM users WHERE id::text = $1`, [p2.id]) : 0;
        const motoristas = await n(`SELECT count(*) AS n FROM users WHERE role = 'DRIVER'`);
        registrar(t.tabela, `posse de conta: PASSENGER vê só a própria conta de passageiro (ANTES ${passageirosDaFranquia}, DEPOIS ${passageiros}) e segue vendo os ${motoristasDaFranquia} motorista(s) da franquia`,
          passageiros === 1 && outro === 0 && motoristas === motoristasDaFranquia, { passageiros, outro, motoristas, motoristasDaFranquia });
      });
    }

    if (t.posseDeUsuario) {
      const c = t.posseDeUsuario;
      // Usuário DRIVER/PASSENGER dono de linhas + outro do mesmo tenant e papel.
      const dono = (await q(`SELECT x.${c}::text AS u, x.tenant_id::text AS t, us.role::text AS papel, count(*)::int AS n FROM ${t.tabela} x JOIN users us ON us.id = x.${c}
        WHERE us.role IN ('DRIVER','PASSENGER') GROUP BY 1,2,3 ORDER BY 4 DESC LIMIT 1`))[0];
      if (!dono) {
        registrar(t.tabela, 'posse por usuário: nenhuma linha de DRIVER/PASSENGER — prova só estrutural', true);
      } else {
        const daFranquia = await n(`SELECT count(*) AS n FROM ${t.tabela} WHERE tenant_id::text = $1`, [dono.t]);
        const outro = (await q(`SELECT id::text AS u FROM users WHERE role::text = $1 AND tenant_id::text = $2 AND id::text <> $3 LIMIT 1`, [dono.papel, dono.t, dono.u]))[0];
        await emContexto({ tipo: 'posse', tenantId: dono.t, userId: dono.u, papel: dono.papel }, async () => {
          const visto = await n(`SELECT count(*) AS n FROM ${t.tabela}`);
          registrar(t.tabela, `posse por usuário: o próprio ${dono.papel} lê só as suas linhas (${visto} de ${daFranquia} da franquia)`, visto === dono.n, { visto, doDono: dono.n, daFranquia });
        });
        if (outro) {
          await emContexto({ tipo: 'posse', tenantId: dono.t, userId: outro.u, papel: dono.papel }, async () => {
            const visto = await n(`SELECT count(*) AS n FROM ${t.tabela} WHERE ${c}::text = $1`, [dono.u]);
            const upd = await db.query(`UPDATE ${t.tabela} SET tenant_id = tenant_id WHERE ${c}::text = $1`, [dono.u]);
            const ins = await erroDe(`INSERT INTO ${t.tabela} SELECT (jsonb_populate_record(NULL::${t.tabela}, jsonb_build_object('tenant_id', $1::text, '${c}', $2::text))).*`, [dono.t, dono.u]);
            registrar(t.tabela, `posse por usuário: outro ${dono.papel} não lê (ANTES ${dono.n}, DEPOIS ${visto}) nem altera as linhas do dono; gravar para ele segue no tenant (fluxo da corrida)`,
              visto === 0 && upd.rowCount === 0 && !RLS.test(ins), { antes: dono.n, depois: visto, update: upd.rowCount, insert: ins.slice(0, 60) || 'aceito' });
          });
        }
      }
    }

    if (t.participacao) {
      const { tabelaMembros: m, colunaReferencia: r, colunaUsuario: u } = t.participacao;
      // Conversa de REDE (tenant NULL) criada só para a prova, com um membro de franquia.
      const membro = (await q(`SELECT id::text AS u, tenant_id::text AS t FROM users WHERE role = 'TENANT_ADMIN' AND tenant_id IS NOT NULL LIMIT 1`))[0];
      const naoMembro = (await q(`SELECT id::text AS u FROM users WHERE role = 'TENANT_ADMIN' AND tenant_id::text = $1 AND id::text <> $2 LIMIT 1`, [membro.t, membro.u]))[0];
      await q('BEGIN');
      const [{ id: conv }] = await q(`INSERT INTO ${t.tabela} (type, name, tenant_id, created_by) VALUES ('GROUP', 'RLS prova participação', NULL, $1) RETURNING id`, [membro.u]);
      await q(`INSERT INTO ${m} (${r}, ${u}) VALUES ($1, $2)`, [conv, membro.u]);
      await q(sqlDoContexto({ tipo: 'tenant', tenantId: membro.t, userId: membro.u })!);
      const vistoMembro = await n(`SELECT count(*) AS n FROM ${t.tabela} WHERE id = $1`, [conv]);
      const updMembro = await db.query(`UPDATE ${t.tabela} SET updated_at = now() WHERE id = $1`, [conv]);
      const delMembro = await db.query(`DELETE FROM ${t.tabela} WHERE id = $1`, [conv]);
      let vistoOutro = -1;
      if (naoMembro) {
        await q(sqlDoContexto({ tipo: 'tenant', tenantId: membro.t, userId: naoMembro.u })!);
        vistoOutro = await n(`SELECT count(*) AS n FROM ${t.tabela} WHERE id = $1`, [conv]);
      }
      await q('ROLLBACK');
      registrar(t.tabela, 'participação: conversa de REDE (tenant NULL) visível e atualizável pelo MEMBRO da franquia, não apagável; invisível a um não-membro do mesmo tenant',
        vistoMembro === 1 && updMembro.rowCount === 1 && delMembro.rowCount === 0 && vistoOutro === 0, { vistoMembro, update: updMembro.rowCount, delete: delMembro.rowCount, vistoNaoMembro: vistoOutro });
    }

    if (t.vinculoLeitura && t.tabela === 'accounting_firms') {
      const rel = (await q(`SELECT r.accounting_firm_id::text AS f, r.tenant_id::text AS t FROM accounting_firm_tenants r LIMIT 1`))[0];
      const contador = (await q(`SELECT au.user_id::text AS u, au.escritorio_id::text AS f FROM accounting_users au WHERE au.user_id IS NOT NULL LIMIT 1`))[0];
      if (rel) {
        const [{ t: dono }] = await q(`SELECT tenant_id::text AS t FROM accounting_firms WHERE id::text = $1`, [rel.f]);
        const estranho = ativos.find((x) => x !== rel.t && x !== dono)!;
        const pela = await emContexto({ tipo: 'tenant', tenantId: rel.t }, () => n(`SELECT count(*) AS n FROM accounting_firms WHERE id::text = $1`, [rel.f]));
        const porOutra = await emContexto({ tipo: 'tenant', tenantId: estranho }, () => n(`SELECT count(*) AS n FROM accounting_firms WHERE id::text = $1`, [rel.f]));
        const upd = await emContexto({ tipo: 'tenant', tenantId: rel.t }, () => db.query(`UPDATE accounting_firms SET razao_social = razao_social WHERE id::text = $1`, [rel.f]).then((r: any) => r.rowCount));
        registrar(t.tabela, 'vínculo: a franquia ATENDIDA lê o escritório (só leitura — UPDATE afeta 0 se não for dela); outra franquia não',
          pela === 1 && porOutra === 0 && (dono === rel.t || upd === 0), { franquiaAtendida: pela, outraFranquia: porOutra, updatePelaAtendida: upd, escritorioDaPropriaFranquia: dono === rel.t });
      }
      if (contador) {
        const visto = await emContexto({ tipo: 'contador', userId: contador.u, papel: 'CONTADOR' }, () => n(`SELECT count(*) AS n FROM accounting_firms WHERE id::text = $1`, [contador.f]));
        registrar(t.tabela, 'vínculo: o CONTADOR lê o próprio escritório', visto === 1, { visto });
      }
    }

    if (t.proprioUsuario) {
      const dono = (await q(`SELECT ${t.proprioUsuario}::text AS u, count(*) OVER () AS total FROM ${t.tabela} WHERE tenant_id IS NULL AND ${t.proprioUsuario} IS NOT NULL LIMIT 1`))[0];
      if (dono) {
        await emContexto({ tipo: 'contador', userId: dono.u, papel: 'CONTADOR' }, async () => {
          const proprio = await n(`SELECT count(*) AS n FROM ${t.tabela} WHERE ${t.proprioUsuario}::text = $1`, [dono.u]);
          const outros = await n(`SELECT count(*) AS n FROM ${t.tabela} WHERE tenant_id IS NULL AND ${t.proprioUsuario}::text IS DISTINCT FROM $1`, [dono.u]);
          const upd = await db.query(`UPDATE ${t.tabela} SET tenant_id = tenant_id WHERE ${t.proprioUsuario}::text = $1`, [dono.u]);
          registrar(t.tabela, `linha de rede do PRÓPRIO usuário: legível por ele, as dos outros não; UPDATE da própria ${t.proprioUsuarioAtualiza ? 'permitido' : 'afeta 0'}`, proprio >= 1 && outros === 0 && upd.rowCount === (t.proprioUsuarioAtualiza ? proprio : 0), { proprio, outros, update: upd.rowCount });
        });
      } else {
        registrar(t.tabela, 'linha própria: nenhuma linha de rede com usuário — prova só estrutural', true);
      }
    }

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

  if (lote === '6') {
    // Default de rede lido dentro da transação da franquia: só CONTROLADORIA_*.
    await emContexto({ tipo: 'tenant', tenantId: ativos[0] }, async () => {
      const aliq = (await q(`SELECT app_config_de_rede('CONTROLADORIA_ALIQUOTA_IMPOSTOS') AS v`))[0].v;
      const fcm = (await q(`SELECT app_config_de_rede('FCM_PRIVATE_KEY') AS v`))[0].v;
      const direto = await n(`SELECT count(*) AS n FROM settings WHERE tenant_id IS NULL`);
      registrar('settings', 'franquia: tabela global invisível, mas a alíquota de rede do DRE chega pela função restrita — e ela NUNCA entrega FCM_PRIVATE_KEY',
        direto === 0 && typeof aliq === 'string' && aliq.length > 0 && fcm === null, { globaisVisiveis: direto, aliquota: aliq ? 'presente (cifrada)' : null, fcm });
    });
  }

  const bypassDepois = (await q(`SELECT current_setting('app.bypass_rls', true) AS v`))[0].v;
  const tenantDepois = (await q(`SELECT current_setting('app.current_tenant', true) AS v`))[0].v;
  registrar('-', 'após o fim da transação a conexão volta ao padrão (SET LOCAL não gruda)', bypassDepois === 'on' && !tenantDepois, { bypassDepois, tenantDepois });
  await db.end();

  // Código REAL do patch via TypeORM, no contexto de uma franquia.
  if (tabelas.length) {
    instalarRlsNoQueryRunner();
    const ds = new DataSource({ type: 'postgres', ...conn, username: conn.user, entities: [], synchronize: false });
    await ds.initialize();
    // Tabela do lote com linhas de franquia (a 1ª pode ser só catálogo de rede).
    const alvo = tabelas.find((x) => x.nulo !== 'catalogo') ?? tabelas[0];
    const t0 = alvo.tabela;
    const [{ t: A }] = await ds.query(`SELECT tenant_id::text AS t FROM ${t0} WHERE tenant_id IS NOT NULL GROUP BY 1 ORDER BY count(*) DESC LIMIT 1`).then((r: any[]) => r.length ? r : [{ t: ativos[0] }]);
    const esperado = Number((await ds.query(`SELECT count(*) AS n FROM ${t0} WHERE tenant_id::text = $1${alvo.nulo === 'catalogo' ? ' OR tenant_id IS NULL' : ''}`, [A]))[0].n);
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
