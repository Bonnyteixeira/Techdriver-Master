import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const { Client } = require('pg');
const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
await db.connect();
const patterns = ['col-%', 'ws-a-%', 'ws-b-%', 'gps-co-%', 'sec-co-%', 'jwtrt-%'];
let total = 0;
for (const p of patterns) {
  const r = await db.query(`SELECT id FROM tenants WHERE slug LIKE $1`, [p]);
  const ids = r.rows.map((x) => x.id);
  if (!ids.length) continue;
  total += ids.length;
  await db.query('DELETE FROM tracking_locations WHERE tenant_id = ANY($1)', [ids]);
  await db.query('DELETE FROM corridas WHERE tenant_id = ANY($1)', [ids]);
  await db.query('DELETE FROM geofences WHERE tenant_id = ANY($1)', [ids]);
  await db.query('DELETE FROM veiculos WHERE tenant_id = ANY($1)', [ids]);
  await db.query('DELETE FROM passageiros WHERE tenant_id = ANY($1)', [ids]);
  await db.query('DELETE FROM motoristas WHERE tenant_id = ANY($1)', [ids]);
  await db.query('DELETE FROM users WHERE tenant_id = ANY($1)', [ids]);
  await db.query(`DELETE FROM tenants WHERE slug LIKE $1`, [p]);
}
await db.query(`DELETE FROM users WHERE tenant_id IS NULL AND email LIKE 'col-%@x.test'`);
console.log('limpos', total, 'tenants de fixture');
await db.end();
