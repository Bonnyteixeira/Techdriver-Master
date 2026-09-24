/* eslint-disable no-console */
// Complemento pontual: cria 1 TENANT_ADMIN por tenant já seedado (tenants.json)
// e reescreve o arquivo no formato { runId, tenants, admins }. Usado uma vez
// porque o seed-carga.ts original criava um único MASTER_ADMIN, que exige MFA
// (MFA_REQUIRED_ROLES) e não loga direto — TENANT_ADMIN não exige.
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import AppDataSource from '../../../src/database/typeorm.config';

const OUT = path.join(__dirname, 'tenants.json');

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const raw = JSON.parse(fs.readFileSync(OUT, 'utf-8'));
  const password = 'GiaiCarga!2026';
  const hash = await argon2.hash(password, { type: argon2.argon2id });
  const admins: Record<string, { email: string; password: string }> = {};
  for (const [key, t] of Object.entries(raw.tenants) as [string, { id: string }][]) {
    const email = `giai2-admin-${key.toLowerCase()}-${raw.runId}@seed.test`;
    await db.query(
      `INSERT INTO users (id, tenant_id, name, email, password_hash, role, status, mfa_enabled, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'TENANT_ADMIN', 'ATIVO', false, now(), now())`,
      [randomUUID(), t.id, `GIAI2 Admin ${key}`, email, hash],
    );
    admins[key] = { email, password };
    console.log(`criado TENANT_ADMIN ${email} para tenant ${key} (${t.id})`);
  }
  raw.admins = admins;
  delete raw.admin;
  fs.writeFileSync(OUT, JSON.stringify(raw, null, 2));
  console.log(`\nAtualizado ${OUT}`);
  await AppDataSource.destroy();
}

main().catch((e) => {
  console.error('ERRO FATAL:', e);
  process.exit(1);
});
