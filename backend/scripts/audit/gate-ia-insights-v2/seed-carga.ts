/* eslint-disable no-console */
/**
 * TECHDRIVER — Auditoria de Performance/DB do módulo IA & Insights (v2, carga real).
 *
 * Cria 3 tenants de tamanhos diferentes (PEQUENO/MEDIO/GRANDE) com motoristas,
 * passageiros e corridas via INSERT ... SELECT (SQL puro, sem passar pelos
 * DTOs/serviços) pra popular volume rápido o suficiente pra medir os endpoints
 * reais que `frontend/src/modules/ia-insights/engine/hooks.ts` consome:
 *   GET /corridas?tenantId=X&limit=500
 *   GET /corridas/stats?tenantId=X
 *   GET /corridas/heatmap?tenantId=X
 *   GET /motoristas?tenantId=X&limit=500
 *   GET /passageiros?tenantId=X&limit=500
 *
 * Também cria 1 usuário MASTER_ADMIN pra logar e medir cada tenant via
 * ?tenantId= explícito (Matriz sempre bypassa o ModuleAccessGuard).
 *
 * IDs dos tenants e credenciais do MASTER_ADMIN são gravados em
 * `tenants.json` (mesma pasta) pra o script de medição reusar.
 *
 *   DB_HOST=localhost DB_PORT=5434 npx ts-node -r tsconfig-paths/register \
 *     scripts/audit/gate-ia-insights-v2/seed-carga.ts
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import AppDataSource from '../../../src/database/typeorm.config';

const OUT = path.join(__dirname, 'tenants.json');

type TenantSpec = {
  key: 'PEQUENO' | 'MEDIO' | 'GRANDE';
  corridas: number;
  motoristas: number;
  passageiros: number;
};

const SPECS: TenantSpec[] = [
  { key: 'PEQUENO', corridas: 1_000, motoristas: 60, passageiros: 250 },
  { key: 'MEDIO', corridas: 20_000, motoristas: 120, passageiros: 500 },
  { key: 'GRANDE', corridas: 100_000, motoristas: 200, passageiros: 800 },
];

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;

  const runId = randomUUID().slice(0, 8);
  const tenants: Record<string, { id: string; slug: string }> = {};

  console.log(`\n=== SEED DE CARGA — run ${runId} ===\n`);

  for (const spec of SPECS) {
    const tenantId = randomUUID();
    const slug = `giai2-${spec.key.toLowerCase()}-${runId}`;
    tenants[spec.key] = { id: tenantId, slug };

    console.log(`--- Tenant ${spec.key} (${tenantId}) ---`);

    // idx_tenants_uma_cidade_uma_franquia exige 1 cidade/estado por franquia ATIVA — cada
    // tenant do seed usa uma "cidade" própria (mesma região de SP pras coordenadas do heatmap).
    await db.query(
      `INSERT INTO tenants (id, name, slug, tenant_type, status, contact_email, city, state, created_at, updated_at)
       VALUES ($1, $2, $3, 'FRANQUIA', 'ATIVO', $4, $5, 'SP', now(), now())`,
      [tenantId, `GIAI2 ${spec.key} ${runId}`, slug, `${slug}@seed.test`, `São Paulo GIAI2 ${spec.key} ${runId}`],
    );

    // ---- motoristas ----
    const motoristaIdsRes = await db.query(
      `INSERT INTO motoristas (id, tenant_id, name, email, phone, cpf, status, rating, total_rides, created_at, updated_at)
       SELECT
         uuid_generate_v4(),
         $1::uuid,
         'Motorista Seed ' || g,
         'motorista-' || g || '-' || $2 || '@seed.test',
         '11' || lpad((900000000 + g)::text, 9, '0'),
         lpad(((g * 7) % 100000000000)::text, 11, '0'),
         (ARRAY['ATIVO','ATIVO','ATIVO','ATIVO','INATIVO','PENDENTE']::motoristas_status_enum[])[1 + floor(random() * 6)::int],
         round((3 + random() * 2)::numeric, 2),
         floor(random() * 800)::int,
         now() - (random() * interval '400 days'),
         now()
       FROM generate_series(1, $3) AS g
       RETURNING id`,
      [tenantId, slug, spec.motoristas],
    );
    const motoristaIds: string[] = motoristaIdsRes.map((r: { id: string }) => r.id);
    console.log(`  motoristas: ${motoristaIds.length}`);

    // ---- passageiros ----
    const passageiroIdsRes = await db.query(
      `INSERT INTO passageiros (id, tenant_id, name, email, phone, cpf, status, rating, total_rides, created_at, updated_at)
       SELECT
         uuid_generate_v4(),
         $1::uuid,
         'Passageiro Seed ' || g,
         'passageiro-' || g || '-' || $2 || '@seed.test',
         '11' || lpad((800000000 + g)::text, 9, '0'),
         lpad(((g * 13) % 100000000000)::text, 11, '0'),
         (ARRAY['ATIVO','ATIVO','ATIVO','ATIVO','ATIVO','BLOQUEADO']::passageiros_status_enum[])[1 + floor(random() * 6)::int],
         round((3 + random() * 2)::numeric, 2),
         floor(random() * 200)::int,
         now() - (random() * interval '400 days'),
         now()
       FROM generate_series(1, $3) AS g
       RETURNING id`,
      [tenantId, slug, spec.passageiros],
    );
    const passageiroIds: string[] = passageiroIdsRes.map((r: { id: string }) => r.id);
    console.log(`  passageiros: ${passageiroIds.length}`);

    // ---- corridas (SP: lat ~ -23.55, lng ~ -46.63, variação plausível) ----
    const BATCH = 20_000;
    let inserted = 0;
    for (let offset = 0; offset < spec.corridas; offset += BATCH) {
      const n = Math.min(BATCH, spec.corridas - offset);
      await db.query(
        `INSERT INTO corridas (
           id, tenant_id, passageiro_id, motorista_id, status,
           origem_endereco, origem_lat, origem_lng,
           destino_endereco, destino_lat, destino_lng,
           distancia_km, duracao_minutos, tarifa_base, valor_total,
           comissao_plataforma, valor_motorista,
           pagamento_metodo, pagamento_status,
           created_at, updated_at, aceito_at, finalizado_at, cancelado_at
         )
         SELECT
           uuid_generate_v4(),
           p.tenant_id,
           p.passageiros[1 + floor(random() * array_length(p.passageiros, 1))::int],
           p.motoristas[1 + floor(random() * array_length(p.motoristas, 1))::int],
           st.status,
           'Rua Seed ' || g || ', São Paulo - SP',
           (-23.55 + (random() - 0.5) * 0.30)::numeric(10,7),
           (-46.63 + (random() - 0.5) * 0.30)::numeric(10,7),
           'Av Seed ' || (g + 1) || ', São Paulo - SP',
           (-23.55 + (random() - 0.5) * 0.30)::numeric(10,7),
           (-46.63 + (random() - 0.5) * 0.30)::numeric(10,7),
           (2 + random() * 18)::numeric(8,2),
           (5 + random() * 40)::int,
           tb.tarifa_base,
           CASE WHEN st.status = 'FINALIZADA' THEN tb.tarifa_base + (random() * 40)::numeric(10,2) ELSE NULL END,
           CASE WHEN st.status = 'FINALIZADA' THEN (tb.tarifa_base * 0.2)::numeric(10,2) ELSE NULL END,
           CASE WHEN st.status = 'FINALIZADA' THEN (tb.tarifa_base * 0.8)::numeric(10,2) ELSE NULL END,
           (ARRAY['PIX','CARTAO_CREDITO','CARTAO_DEBITO','CARTEIRA_DIGITAL','DINHEIRO']::corridas_pagamento_metodo_enum[])[1 + floor(random() * 5)::int],
           CASE WHEN st.status = 'FINALIZADA' THEN 'APROVADO' ELSE 'PENDENTE' END::corridas_pagamento_status_enum,
           rnd.created_at,
           rnd.created_at,
           rnd.created_at + (random() * interval '5 minutes'),
           CASE WHEN st.status = 'FINALIZADA' THEN rnd.created_at + (random() * interval '50 minutes' + interval '5 minutes') ELSE NULL END,
           CASE WHEN st.status = 'CANCELADA' THEN rnd.created_at + (random() * interval '10 minutes') ELSE NULL END
         FROM generate_series(1, $4) AS g
         CROSS JOIN LATERAL (SELECT $1::uuid AS tenant_id, $2::uuid[] AS motoristas, $3::uuid[] AS passageiros) p
         CROSS JOIN LATERAL (
           SELECT now() - (random() * interval '90 days') AS created_at, random() AS status_rand
         ) rnd
         CROSS JOIN LATERAL (
           SELECT CASE
             WHEN rnd.status_rand < 0.15 THEN 'CANCELADA'::corridas_status_enum
             WHEN rnd.status_rand < 0.20 THEN 'EM_ANDAMENTO'::corridas_status_enum
             ELSE 'FINALIZADA'::corridas_status_enum
           END AS status
         ) st
         CROSS JOIN LATERAL (SELECT (8 + random() * 12)::numeric(10,2) AS tarifa_base) tb`,
        [tenantId, motoristaIds, passageiroIds, n],
      );
      inserted += n;
      process.stdout.write(`\r  corridas: ${inserted}/${spec.corridas}`);
    }
    console.log('');
  }

  // ---- 1 TENANT_ADMIN por tenant pra medir. TENANT_ADMIN não está em
  // MFA_REQUIRED_ROLES (só MASTER_ADMIN/SUPER_ADMIN/FINANCIAL_ADMIN/
  // SUPPORT_ADMIN/AUDITOR_ADMIN exigem MFA — src/auth/mfa.service.ts), então
  // loga direto sem passar pelo fluxo de setup de MFA. `enabledModules` do
  // tenant fica '{}' (default) => ModuleAccessGuard libera tudo pra
  // TENANT_ADMIN (ver module-access.guard.ts). O tenant do próprio JWT já
  // trava o escopo (resolveScope/scopedTenantId) — não precisa de ?tenantId=.
  const adminPassword = 'GiaiCarga!2026';
  const hash = await argon2.hash(adminPassword, { type: argon2.argon2id });
  const admins: Record<string, { email: string; password: string }> = {};
  for (const spec of SPECS) {
    const t = tenants[spec.key];
    const adminId = randomUUID();
    const adminEmail = `giai2-admin-${spec.key.toLowerCase()}-${runId}@seed.test`;
    await db.query(
      `INSERT INTO users (id, tenant_id, name, email, password_hash, role, status, mfa_enabled, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'TENANT_ADMIN', 'ATIVO', false, now(), now())`,
      [adminId, t.id, `GIAI2 Admin ${spec.key}`, adminEmail, hash],
    );
    admins[spec.key] = { email: adminEmail, password: adminPassword };
  }

  fs.writeFileSync(
    OUT,
    JSON.stringify(
      {
        runId,
        tenants,
        admins,
      },
      null,
      2,
    ),
  );
  console.log(`\nGravado em ${OUT}`);

  // ---- confirma contagens ----
  const counts = await db.query(
    `SELECT t.name, c.tenant_id, count(*) AS corridas
     FROM corridas c JOIN tenants t ON t.id = c.tenant_id
     WHERE c.tenant_id = ANY($1::uuid[])
     GROUP BY t.name, c.tenant_id
     ORDER BY count(*) ASC`,
    [Object.values(tenants).map((t) => t.id)],
  );
  console.log('\n=== Contagens finais (corridas) ===');
  console.table(counts);

  await AppDataSource.destroy();
}

main().catch((e) => {
  console.error('ERRO FATAL:', e);
  process.exit(1);
});
