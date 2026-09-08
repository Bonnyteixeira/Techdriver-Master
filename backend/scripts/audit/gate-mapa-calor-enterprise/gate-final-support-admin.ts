/* eslint-disable no-console */
/**
 * Gate Final — complemento de RBAC: SUPPORT_ADMIN estava ausente do harness
 * rbac-seguranca.ts (só cobria MASTER/SUPER/AUDITOR/FINANCIAL). O prompt de
 * certificação definitiva lista SUPPORT_ADMIN explicitamente. Prova ao vivo,
 * sem assumir pela leitura do código que ADMIN_ROLES cobre.
 */
import 'reflect-metadata';
import { randomUUID } from 'crypto';
import AppDataSource from '../../../src/database/typeorm.config';
import { get, post, login, seedUser, printResults } from './_lib';

const PW = 'GateFinalSupport!2026';

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  const db = { query: (sql: string, p?: any[]) => qr.query(sql, p) } as any;

  const email = `gfsa-support-${randomUUID().slice(0, 8)}@x.test`;
  await seedUser(db, randomUUID(), email, 'SUPPORT_ADMIN', null, PW);
  const mfa: any = {};
  const token = await login(email, PW, { get: () => mfa.s, set: (s: string) => { mfa.s = s; } });

  const alvo = (await db.query(`SELECT id FROM tenants WHERE name LIKE 'GESC-%' LIMIT 2`)).map((r: any) => r.id);
  const R: Record<string, boolean> = {};

  const rede = await get('/heatmap', token);
  R['SUPPORT_ADMIN: GET /heatmap sem tenantId → 200 (vê rede)'] = rede.status === 200;

  const franquia = await get(`/heatmap?tenantId=${alvo[0]}`, token);
  R['SUPPORT_ADMIN: GET /heatmap?tenantId= → 200 (filtra franquia)'] = franquia.status === 200;

  const cmp = await get(`/heatmap/comparativo?tenantIds=${alvo.join(',')}`, token);
  R['SUPPORT_ADMIN: GET /heatmap/comparativo → 200 (papel Matriz)'] = cmp.status === 200;

  const status = await get('/heatmap/status', token);
  R['SUPPORT_ADMIN: GET /heatmap/status → 403 (só MASTER/SUPER/AUDITOR)'] = status.status === 403;

  const rebuild = await post('/heatmap/rebuild', token, {});
  R['SUPPORT_ADMIN: POST /heatmap/rebuild → 403 (só MASTER/SUPER)'] = rebuild.status === 403;

  printResults(R);
  await qr.release();
  await AppDataSource.destroy();
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
