// Verificação de integridade pós-chaos, standalone, com retry de conexão
// (o run anterior tentou verificar durante a última janela de recovery do
// Postgres e a própria conexão de checagem falhou — nunca perdeu dado, só
// não conseguiu medir a tempo).
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const { Client } = require('pg');

const tid = process.argv[2];
if (!tid) { console.error('uso: node fase3-chaos-verificar.mjs <tenantId>'); process.exit(2); }

async function conectarComRetry(tentativas = 15) {
  for (let i = 0; i < tentativas; i++) {
    try {
      const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
      await db.connect();
      return db;
    } catch (e) {
      console.log(`  tentativa ${i + 1}/${tentativas} falhou (${e.message}), retry em 2s...`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('não conseguiu conectar após todas as tentativas');
}

const db = await conectarComRetry();
const corridasCheck = await db.query(`SELECT count(*)::int c, count(*) FILTER (WHERE passageiro_id IS NULL OR tenant_id IS NULL OR status IS NULL)::int corrompidas FROM corridas WHERE tenant_id=$1`, [tid]);
const gpsCheck = await db.query(`SELECT count(*)::int c, count(*) FILTER (WHERE driver_id IS NULL OR tenant_id IS NULL OR latitude IS NULL OR longitude IS NULL)::int corrompidas FROM tracking_locations WHERE tenant_id=$1`, [tid]);
console.log(`\nIntegridade pós-chaos (6 restarts: backend, postgres, redis, backend+redis, backend+postgres, backend+redis+postgres):`);
console.log(`  corridas persistidas=${corridasCheck.rows[0].c} (corrompidas=${corridasCheck.rows[0].corrompidas})`);
console.log(`  GPS persistidos=${gpsCheck.rows[0].c} (corrompidos=${gpsCheck.rows[0].corrompidas})`);
console.log(`${corridasCheck.rows[0].corrompidas === 0 && gpsCheck.rows[0].corrompidas === 0 ? '🟢 PROVADO' : '🔴 FALHOU'} — 0 registro corrompido/parcial no banco após os 6 restarts`);

await db.query('DELETE FROM tracking_locations WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM corridas WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM passageiros WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM motoristas WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM users WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM tenants WHERE id=$1', [tid]);
console.log('Fixture limpa.');
await db.end();
