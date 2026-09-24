/* eslint-disable no-console */
/**
 * TECHDRIVER — Aprofundamento de performance do Mapa de Calor (heatmap).
 *
 * Cria:
 *  - 1 TENANT_ADMIN para o tenant GIGANTE (500k/1M corridas, id fixo abaixo,
 *    seedado via SQL puro em seed-gigante.sql / seed-gigante-mais-500k.sql).
 *  - 1 MASTER_ADMIN sem MFA (mfa_enabled=false — o app permite MASTER_ADMIN
 *    logar sem MFA configurado) pra medir o cenário "rede toda" (GET
 *    /corridas/heatmap sem ?tenantId=), que varre TODOS os tenants.
 *
 * Reaproveita o padrão de scripts/audit/gate-ia-insights-v2/seed-carga.ts.
 *
 *   DB_HOST=localhost DB_PORT=5434 npx ts-node -r tsconfig-paths/register \
 *     scripts/audit/mapa-calor-escala-2026-09/admins.ts
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import AppDataSource from '../../../src/database/typeorm.config';

const GIGANTE_TENANT_ID = '8abc92f3-b3dd-43d4-a2ff-54589b84ddec';
const OUT = path.join(__dirname, 'creds.json');

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const password = 'PerfEscala!2026';
  const hash = await argon2.hash(password, { type: argon2.argon2id });

  const giganteAdminEmail = 'perfaudit-admin-gigante-8abc92f3@seed.test';
  await db.query(
    `INSERT INTO users (id, tenant_id, name, email, password_hash, role, status, mfa_enabled, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, 'TENANT_ADMIN', 'ATIVO', false, now(), now())
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
    [randomUUID(), GIGANTE_TENANT_ID, 'PerfAudit Admin GIGANTE', giganteAdminEmail, hash],
  );
  console.log(`TENANT_ADMIN GIGANTE: ${giganteAdminEmail}`);

  const masterEmail = 'perfaudit-master-8abc92f3@seed.test';
  await db.query(
    `INSERT INTO users (id, tenant_id, name, email, password_hash, role, status, mfa_enabled, created_at, updated_at)
     VALUES ($1, NULL, $2, $3, $4, 'MASTER_ADMIN', 'ATIVO', false, now(), now())
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
    [randomUUID(), 'PerfAudit Master', masterEmail, hash],
  );
  console.log(`MASTER_ADMIN (rede toda): ${masterEmail}`);

  fs.writeFileSync(
    OUT,
    JSON.stringify(
      {
        giganteTenantId: GIGANTE_TENANT_ID,
        giganteAdmin: { email: giganteAdminEmail, password },
        master: { email: masterEmail, password },
      },
      null,
      2,
    ),
  );
  console.log(`Gravado em ${OUT}`);

  await AppDataSource.destroy();
}

main().catch((e) => {
  console.error('ERRO FATAL:', e);
  process.exit(1);
});
