/* eslint-disable no-console */
/**
 * Gate Definitivo — rebuild dos últimos 12 dias + reconciliação forense ao
 * centavo dos DOIS grãos de snapshot (heatmap_snapshots por tenant e
 * heatmap_network_snapshots colapsado) contra a fonte primária `corridas`,
 * para cada dia fechado da janela. API + Postgres + BullMQ reais.
 */
import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import AppDataSource from '../../../src/database/typeorm.config';
import { post, login, seedUser } from './_lib';

const PW = 'GateDef!2026';
const OUT = path.join(__dirname, 'gate-definitivo-reconciliacao.json');

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;

  const email = `gdef-${randomUUID().slice(0, 8)}@x.test`;
  await seedUser(db, randomUUID(), email, 'MASTER_ADMIN', null, PW);
  const mfa: any = {};
  const token = await login(email, PW, { get: () => mfa.s, set: (s: string) => { mfa.s = s; } });

  const hoje = new Date();
  const desde = new Date(hoje.getTime() - 12 * 86400_000).toISOString().slice(0, 10);
  const ate = new Date(hoje.getTime() - 1 * 86400_000).toISOString().slice(0, 10);
  console.log(`Rebuild ${desde} → ${ate} (engine real / fila BullMQ)...`);
  const base = new Date((await db.query('SELECT COALESCE(ultimo_backfill,to_timestamp(0)) b FROM heatmap_snapshot_meta WHERE id=1'))[0].b).getTime();
  await post('/heatmap/rebuild', token, { desde, ate });
  let secs = 0;
  const t0 = performance.now();
  for (let i = 0; i < 1200; i++) {
    const r = await db.query('SELECT ultimo_backfill b FROM heatmap_snapshot_meta WHERE id=1');
    if (r?.[0]?.b && new Date(r[0].b).getTime() > base) { secs = (performance.now() - t0) / 1000; break; }
    await new Promise((res) => setTimeout(res, 2000));
  }
  console.log(`Backfill concluído em ${secs.toFixed(0)}s`);

  const dias: string[] = [];
  for (let d = new Date(`${desde}T00:00:00Z`); d.toISOString().slice(0, 10) <= ate; d.setUTCDate(d.getUTCDate() + 1)) {
    dias.push(d.toISOString().slice(0, 10));
  }

  const linhas: any[] = [];
  let okTudo = true;
  for (const dia of dias) {
    const [snap] = await db.query(
      `SELECT COALESCE(SUM(corridas),0)::int c, COALESCE(SUM(corridas_finalizadas),0)::int f,
              COALESCE(SUM(corridas_canceladas),0)::int x, COALESCE(SUM(receita),0)::numeric(14,2) r
       FROM heatmap_snapshots WHERE data_referencia=$1::date AND hora_referencia=-1`, [dia]);
    const [net] = await db.query(
      `SELECT COALESCE(SUM(corridas),0)::int c, COALESCE(SUM(corridas_finalizadas),0)::int f,
              COALESCE(SUM(corridas_canceladas),0)::int x, COALESCE(SUM(receita),0)::numeric(14,2) r
       FROM heatmap_network_snapshots WHERE tenant_id IS NULL AND hora_referencia=-1 AND data_referencia=$1::date`, [dia]);
    const [live] = await db.query(
      `SELECT COUNT(*)::int c, COUNT(*) FILTER (WHERE status='FINALIZADA')::int f,
              COUNT(*) FILTER (WHERE status='CANCELADA')::int x,
              COALESCE(SUM(valor_total) FILTER (WHERE status='FINALIZADA'),0)::numeric(14,2) r
       FROM corridas c WHERE c.created_at >= $1::date AND c.created_at < ($1::date + INTERVAL '1 day')
         AND c.origem_lat IS NOT NULL AND c.origem_lng IS NOT NULL`, [dia]);
    const eq = (a: any, b: any) => Math.abs(Number(a) - Number(b)) < 0.01;
    const okTenant = eq(snap.c, live.c) && eq(snap.f, live.f) && eq(snap.x, live.x) && eq(snap.r, live.r);
    const okRede = eq(net.c, live.c) && eq(net.f, live.f) && eq(net.x, live.x) && eq(net.r, live.r);
    if (!okTenant || !okRede) okTudo = false;
    linhas.push({ dia, snapshotTenant: snap, snapshotRede: net, corridasLive: live, okTenant, okRede });
    console.log(`  ${dia}  tenant:${okTenant ? '✅' : '❌'} rede:${okRede ? '✅' : '❌'}  snap=${snap.c}/${snap.f}/${snap.x}/R$${snap.r}  live=${live.c}/${live.f}/${live.x}/R$${live.r}`);
  }

  await db.query('DELETE FROM users WHERE email=$1', [email]);
  fs.writeFileSync(OUT, JSON.stringify({ quando: new Date().toISOString(), janela: { desde, ate }, backfillSegundos: Math.round(secs), okTudo, dias: linhas }, null, 2));
  console.log(`\n${okTudo ? '✅ RECONCILIAÇÃO AO CENTAVO — todos os dias, ambos os grãos' : '❌ DIVERGÊNCIA'}  → ${OUT}`);
  await qr.release();
  await AppDataSource.destroy();
  process.exit(okTudo ? 0 : 1);
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
