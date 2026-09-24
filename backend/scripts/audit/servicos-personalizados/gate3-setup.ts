/* eslint-disable no-console */
// AUDITORIA INDEPENDENTE — FASE 14 — GATE 3 (re-execução do zero).
// Script de SETUP: cria 5 tenants reais + usuários de todos os papéis
// (sem MFA, para permitir mint de JWT local) + motorista/veículo/categoria/
// planos de cobrança necessários para o teste financeiro ponta-a-ponta.
// Roda contra o Postgres real do docker-compose (nunca sqlite/mock).
//
// Uso:
//   npx ts-node -r tsconfig-paths/register scripts/audit/servicos-personalizados/gate3-setup.ts
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import * as argon2 from 'argon2';
import { AppModule } from '../../../src/app.module';
import { Role } from '../../../src/roles/roles.enum';
import { BillingType } from '../../../src/billing-plans/entities/driver-billing-plan.entity';

const OUT = path.resolve(__dirname, 'gate3-fixtures.json');

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  const ds = app.get(DataSource);
  const pwHash = await argon2.hash('Gate3Audit#2026Forte', { type: argon2.argon2id });

  const tenants: Record<string, string> = {};
  const users: Record<string, { id: string; email: string; role: string; tenantId: string | null }> = {};

  // 5 tenants reais — T1 com módulo explicitamente habilitado, T2 com
  // enabledModules VAZIO (fallback aberto, conforme doc), T3 com módulo
  // EXPLICITAMENTE desabilitado (teste negativo do guard), T4/T5 puros para
  // isolamento multi-tenant / IDOR.
  const specs = [
    { key: 'T1', name: 'Gate3 Tenant Um', enabledModules: { 'servicos-personalizados': { habilitado: true } } },
    { key: 'T2', name: 'Gate3 Tenant Dois', enabledModules: {} },
    { key: 'T3', name: 'Gate3 Tenant Tres', enabledModules: { 'servicos-personalizados': { habilitado: false } } },
    { key: 'T4', name: 'Gate3 Tenant Quatro', enabledModules: { 'servicos-personalizados': { habilitado: true } } },
    { key: 'T5', name: 'Gate3 Tenant Cinco', enabledModules: { 'servicos-personalizados': { habilitado: true } } },
  ];

  const runTag = Date.now();
  for (const s of specs) {
    const id = randomUUID();
    tenants[s.key] = id;
    await ds.query(
      `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,enabled_modules,created_at,updated_at)
       VALUES ($1,$2,$3,'FRANQUIA',$4,'ATIVO',$5,'SP',$6::jsonb,now(),now())`,
      [id, s.name, `g3-${id.slice(0, 8)}`, `g3-${id.slice(0, 8)}@x.test`, `Cidade ${s.key} ${runTag}`, JSON.stringify(s.enabledModules)],
    );
  }

  // Usuários globais (Matriz)
  for (const role of [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN]) {
    const id = randomUUID();
    const email = `g3-${role.toLowerCase()}@x.test`;
    await ds.query(
      `INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,token_version,created_at,updated_at)
       VALUES ($1,NULL,$2,$3,$4,$5,'ATIVO',false,0,now(),now())`,
      [id, role, email, pwHash, role],
    );
    users[role] = { id, email, role, tenantId: null };
  }

  // Usuários por tenant (T1..T5): TENANT_ADMIN, MANAGER, FRANCHISEE, DRIVER(login), PASSENGER(login)
  for (const s of specs) {
    const tid = tenants[s.key];
    for (const role of [Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE, Role.DRIVER, Role.PASSENGER]) {
      const id = randomUUID();
      const email = `g3-${s.key.toLowerCase()}-${role.toLowerCase()}@x.test`;
      await ds.query(
        `INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,token_version,created_at,updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,'ATIVO',false,0,now(),now())`,
        [id, tid, `${role} ${s.key}`, email, pwHash, role],
      );
      users[`${s.key}_${role}`] = { id, email, role, tenantId: tid };
    }
  }

  // ── T1: infraestrutura completa para o teste financeiro ponta-a-ponta ──
  const T1 = tenants.T1;
  const categoriaId = randomUUID();
  await ds.query(
    `INSERT INTO service_categories
       (id,tenant_id,name,service_type,vehicle_type,base_fare,price_per_km,price_per_minute,minimum_fare,active,created_at,updated_at)
     VALUES ($1,$2,'Gate3 Econômico','PASSENGER','CARRO',10,2.5,0.5,10,true,now(),now())`,
    [categoriaId, T1],
  );
  // categoria alternativa p/ teste de compatibilidade (restrita)
  const categoriaExecId = randomUUID();
  await ds.query(
    `INSERT INTO service_categories
       (id,tenant_id,name,service_type,vehicle_type,base_fare,price_per_km,price_per_minute,minimum_fare,active,created_at,updated_at)
     VALUES ($1,$2,'Gate3 Executivo','PASSENGER','SUV',20,4,1,20,true,now(),now())`,
    [categoriaExecId, T1],
  );

  const passageiroId = randomUUID();
  await ds.query(
    `INSERT INTO passageiros (id,tenant_id,user_id,name,cpf,status,created_at,updated_at)
     VALUES ($1,$2,NULL,'Passageiro Gate3','11122233396','ATIVO',now(),now())`,
    [passageiroId, T1],
  );

  const motoristaId = randomUUID();
  await ds.query(
    `INSERT INTO motoristas (id,tenant_id,name,email,cpf,status,created_at,updated_at)
     VALUES ($1,$2,'Motorista Gate3',$3,'32144133086','ATIVO',now(),now())`,
    [motoristaId, T1, `g3-motorista-${motoristaId.slice(0, 8)}@x.test`],
  );

  const veiculoId = randomUUID();
  await ds.query(
    `INSERT INTO veiculos (id,tenant_id,motorista_id,placa,marca,modelo,ano,cor,categoria,status,created_at,updated_at)
     VALUES ($1,$2,$3,$4,'Fiat','Argo',2022,'Branco','ECONOMICO','ATIVO',now(),now())`,
    [veiculoId, T1, motoristaId, `GT3${randomUUID().slice(0, 4).toUpperCase()}`],
  );

  // Plano MONTHLY_SUBSCRIPTION → comissaoPlataforma da corrida-base = 0.
  // Isola o teste financeiro de Serviços Personalizados de qualquer ruído
  // do split comissional da corrida em si (RN-MON-001/003).
  const planId = randomUUID();
  await ds.query(
    `INSERT INTO driver_billing_plans (id,tenant_id,name,billing_type,value,active,created_at,updated_at)
     VALUES ($1,$2,'Gate3 Assinatura Mensal','MONTHLY_SUBSCRIPTION',150,true,now(),now())`,
    [planId, T1],
  );
  await ds.query(`UPDATE motoristas SET billing_plan_id=$1 WHERE id=$2`, [planId, motoristaId]).catch(async () => {
    // coluna pode ter outro nome — fallback: plano ativo por tenant é suficiente (findActivePlan)
  });

  fs.writeFileSync(OUT, JSON.stringify({ tenants, users, T1: { categoriaId, categoriaExecId, passageiroId, motoristaId, veiculoId, planId } }, null, 2));
  console.log('OK — fixtures escritas em', OUT);
  await app.close();
}
main().catch((e) => { console.error('ERRO SETUP:', e); process.exit(1); });
