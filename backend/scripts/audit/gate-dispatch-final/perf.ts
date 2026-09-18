/* eslint-disable no-console */
// GATE FINAL ENTERPRISE — Central de Despacho · teste de carga REAL do motor.
// Boota o AppModule inteiro contra o Postgres/Redis reais do docker-compose e
// chama DispatchService.resolve() sob concorrência crescente (100 → 5.000),
// medindo latência real (p50/p95/p99/max), throughput e nº de convocados.
//
//   DB_HOST=localhost DB_PORT=5434 DB_USERNAME=techdriver DB_NAME=techdriver_db \
//   DB_PASSWORD=<.env> REDIS_HOST=localhost REDIS_PORT=6382 \
//   TS_NODE_TRANSPILE_ONLY=1 npx ts-node -r tsconfig-paths/register scripts/audit/gate-dispatch-final/perf.ts <tenantId>
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../../src/app.module';
import { DispatchService } from '../../../src/dispatch/dispatch.service';
import { DataSource } from 'typeorm';

function pct(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const i = Math.max(0, Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[i];
}

async function main() {
  const tenantId = process.argv[2];
  if (!tenantId) throw new Error('uso: perf.ts <tenantId>');

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const dispatch = app.get(DispatchService);
  const ds = app.get(DataSource);

  // Um centro plausível pro tenant (média das origens reais de corridas dele).
  const [centro] = await ds.query(
    `SELECT AVG(origem_lat)::float AS lat, AVG(origem_lng)::float AS lng FROM corridas WHERE tenant_id = $1 AND origem_lat IS NOT NULL`,
    [tenantId],
  );
  const origemLat = centro?.lat ?? -23.55;
  const origemLng = centro?.lng ?? -46.63;
  const [{ count: motAtivos }] = await ds.query(
    `SELECT count(*)::int AS count FROM motoristas WHERE tenant_id = $1 AND status = 'ATIVO'`,
    [tenantId],
  );
  console.log(`tenant=${tenantId}  motoristas ATIVOS=${motAtivos}  origem≈(${origemLat.toFixed(4)},${origemLng.toFixed(4)})`);

  const cargas = process.env.CARGAS ? process.env.CARGAS.split(',').map(Number) : [100, 500, 1000];
  const CONC = Number(process.env.CONC || 100); // requisições verdadeiramente simultâneas por vez
  const resultados: any[] = [];
  const flush = () => require('fs').writeFileSync(
    __dirname + '/perf-resultado.json',
    JSON.stringify({ tenantId, motAtivos, geradoEm: new Date().toISOString(), concorrenciaMax: CONC, resultados }, null, 2),
  );

  // warm-up
  for (let i = 0; i < 20; i++) await dispatch.resolve({ tenantId, origemLat, origemLng, categoriaId: null });

  for (const n of cargas) {
    const lat: number[] = [];
    let convocadosTot = 0;
    let erros = 0;
    const t0 = Date.now();
    const BLOCO = CONC;
    for (let base = 0; base < n; base += BLOCO) {
      const lote = Math.min(BLOCO, n - base);
      await Promise.all(
        Array.from({ length: lote }, async () => {
          const s = process.hrtime.bigint();
          try {
            const r = await dispatch.resolve({ tenantId, origemLat, origemLng, categoriaId: null });
            convocadosTot += r.convocados.length;
          } catch {
            erros++;
          }
          lat.push(Number(process.hrtime.bigint() - s) / 1e6);
        }),
      );
    }
    const wall = (Date.now() - t0) / 1000;
    lat.sort((a, b) => a - b);
    const row = {
      concorrencia: n,
      wall_s: +wall.toFixed(2),
      throughput_rps: +(n / wall).toFixed(1),
      p50_ms: +pct(lat, 50).toFixed(1),
      p95_ms: +pct(lat, 95).toFixed(1),
      p99_ms: +pct(lat, 99).toFixed(1),
      max_ms: +lat[lat.length - 1].toFixed(1),
      convocados_medio: +(convocadosTot / n).toFixed(2),
      erros,
    };
    resultados.push(row);
    console.error('ROW ' + JSON.stringify(row));
    flush();
  }

  flush();
  await app.close();
  console.log('OK — perf-resultado.json gravado');
}
main().catch((e) => { console.error(e); process.exit(1); });
