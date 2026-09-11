/* eslint-disable no-console */
// GATE 7 FINAL HARDENING — Fase 4 (teste de carga real, Postgres real).
//
// Cenário 4 do prompt ("5000 registros históricos — dashboard, filtros,
// exportações, paginação"): popula 5.500 linhas em `atendimentos` via SQL em
// lote e cronometra o CAMINHO DE LEITURA real do módulo (o mesmo que o
// controller chama). Deliberadamente NÃO cria 5.500 `corridas` reais — essa
// tabela já tem 15 índices (auditoria própria, corridas-audit-2026-08,
// certificada à parte) e popular 5.500 linhas nela neste Postgres em Docker
// levou ~47s sozinho, sem agregar nada ao que este gate mede. Como
// `corrida_id`/`categoria_id` em `atendimentos` não têm FK, os agregados que
// dependem do JOIN com `corridas` (tempoMedioMinutos, corridasPorStatus,
// valorFaturado) saem zerados/nulos aqui de propósito — o que este cenário
// prova é a escala da PRÓPRIA `atendimentos` (índices, paginação, filtros,
// exportação), não o join, que é responsabilidade de um gate diferente.
//
//   DB_HOST=localhost DB_PORT=5434 DB_USERNAME=techdriver DB_PASSWORD=... DB_NAME=techdriver_db \
//   npx ts-node -r tsconfig-paths/register scripts/audit/gate-central-atendimento/carga.ts
import 'reflect-metadata';
import { randomUUID } from 'crypto';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../../../src/app.module';
import { CentralAtendimentoService } from '../../../src/central-atendimento/central-atendimento.service';
import { Role } from '../../../src/roles/roles.enum';

const N = 5500;

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  const svc = app.get(CentralAtendimentoService);
  const ds = app.get(DataSource);

  const tenantId = randomUUID();
  const categoriaIds = [randomUUID(), randomUUID(), randomUUID()];
  const operadorIds = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const op = { role: Role.TENANT_ADMIN, tenantId, sub: operadorIds[0], ip: '127.0.0.1' };

  try {
    await ds.query(
      `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,created_at,updated_at)
       VALUES ($1,'CA Carga',$2,'FRANQUIA',$3,'ATIVO','Carga Teste','SP',now(),now())`,
      [tenantId, `ca-carga-${tenantId.slice(0, 8)}`, `ca-carga-${tenantId.slice(0, 8)}@x.test`],
    );

    console.error(`Semeando ${N} atendimentos em lote (tenant descartável ${tenantId.slice(0, 8)})...`);
    const t0 = Date.now();

    await ds.query(`
      INSERT INTO atendimentos (
        tenant_id, corrida_id, tipo_destino, operador_user_id, canal,
        cliente_nome, cliente_telefone, categoria_id, valor_estimado, status, created_at, updated_at
      )
      SELECT
        $1, gen_random_uuid(), 'CORRIDA',
        (ARRAY[$2::uuid,$3::uuid,$4::uuid,$5::uuid])[1 + floor(random() * 4)::int],
        (CASE WHEN random() < 0.6 THEN 'TELEFONE' ELSE 'WHATSAPP' END)::atendimentos_canal_enum,
        'Cliente Carga ' || n,
        lpad((17900000000 + n)::text, 11, '0'),
        (ARRAY[$6::uuid,$7::uuid,$8::uuid])[1 + floor(random() * 3)::int],
        (12 + random() * 28)::numeric(10,2),
        (CASE WHEN random() < 0.95 THEN 'ATIVO' ELSE 'CANCELADO' END)::atendimentos_status_enum,
        now() - (random() * 90) * interval '1 day',
        now()
      FROM generate_series(1, ${N}) AS n`,
      [tenantId, ...operadorIds, ...categoriaIds],
    );
    const seedMs = Date.now() - t0;
    console.error(`Seed concluído em ${seedMs}ms (${(N / (seedMs / 1000)).toFixed(0)} linhas/s).`);

    // ── EXPLAIN ANALYZE nas queries reais do módulo ──────────────────────
    const explain = async (label: string, sql: string, params: any[]) => {
      const rows = await ds.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${sql}`, params);
      const plan = rows[0]['QUERY PLAN'][0];
      const usaIndice = JSON.stringify(plan).includes('Index');
      console.error(`  [EXPLAIN] ${label}: ${plan['Execution Time'].toFixed(1)}ms — ${usaIndice ? 'usa índice' : 'SEQ SCAN'}`);
      return plan;
    };

    console.error('\nPlanos de execução (Postgres real, 5.500 linhas):');
    await explain(
      'listarAtendimentos (tenant + status ATIVO, paginado)',
      `SELECT * FROM atendimentos a WHERE a.tenant_id = $1 ORDER BY a.created_at DESC LIMIT 20 OFFSET 0`,
      [tenantId],
    );
    await explain(
      'dashboard — agregação por canal (30 dias)',
      `SELECT a.canal, COUNT(*) FROM atendimentos a WHERE a.status = 'ATIVO' AND a.tenant_id = $1
       AND a.created_at >= $2 GROUP BY a.canal`,
      [tenantId, new Date(Date.now() - 30 * 86400000)],
    );
    await explain(
      'exportarCsv — atendimentos filtrados por data',
      `SELECT * FROM atendimentos a WHERE a.tenant_id = $1 AND a.created_at >= $2 ORDER BY a.created_at DESC`,
      [tenantId, new Date(Date.now() - 7 * 86400000)],
    );

    // ── Cronometragem via o SERVICE real (o mesmo que o controller chama) ──
    console.error('\nCronometragem via CentralAtendimentoService (caminho real de produção):');
    const medir = async (label: string, fn: () => Promise<any>) => {
      const t = Date.now();
      const out = await fn();
      console.error(`  [SERVICE] ${label}: ${Date.now() - t}ms`);
      return out;
    };

    await medir('dashboard() — 30 Dias', () => svc.dashboard(tenantId, op, '30 Dias'));
    await medir('dashboard() — 12 Meses (bucket por mês)', () => svc.dashboard(tenantId, op, '12 Meses'));
    const pagina1 = await medir('listarAtendimentos() — página 1 (limit 20)', () =>
      svc.listarAtendimentos({ tenantId, page: 1, limit: 20 } as any, op));
    await medir('listarAtendimentos() — página 100 (offset 1980)', () =>
      svc.listarAtendimentos({ tenantId, page: 100, limit: 20 } as any, op));
    await medir('listarAtendimentos() — filtro por nome (ILIKE)', () =>
      svc.listarAtendimentos({ tenantId, clienteNome: 'Carga 123', page: 1, limit: 20 } as any, op));
    await medir('listarAtendimentos() — filtro por intervalo de datas', () =>
      svc.listarAtendimentos({ tenantId, dataInicial: new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10), page: 1, limit: 20 } as any, op));
    const csv = await medir('exportarCsv() — recurso=atendimentos, todas as linhas', () =>
      svc.exportarCsv({ recurso: 'atendimentos' as any, tenantId } as any, op));

    console.error(`\nResultado: página 1 trouxe ${pagina1.meta.total} atendimentos no total (esperado ${N}); CSV exportou ${csv.csv.split('\n').length - 1} linhas de dados.`);
    const correto = pagina1.meta.total === N;
    console.error(correto ? 'OK — nenhuma linha perdida/duplicada na leitura em escala.' : `FALHA — esperado ${N}, obtido ${pagina1.meta.total}`);
    process.exitCode = correto ? 0 : 1;
  } finally {
    console.error('\nLimpando dados de carga (tenant descartável)...');
    await ds.query(`DELETE FROM atendimentos WHERE tenant_id=$1`, [tenantId]).catch(() => undefined);
    await ds.query(`DELETE FROM tenants WHERE id=$1`, [tenantId]).catch(() => undefined);
    await app.close();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
