/* eslint-disable no-console */
/**
 * GATE 7.3 (R-1) — cenário PERSISTENTE para validação no navegador.
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate73/seed-portal.ts        (cria)
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate73/seed-portal.ts --drop (remove)
 *
 * Cria:
 *   - franquia "Portal Contábil DEMO" (Catanduva/SP) com receita real na Controladoria
 *   - admin da franquia: portal-demo-admin@techdriver.com.br / Demo!Portal2026
 *   - contador: portal-demo-contador@abc.test / Demo!Contador2026 (role CONTADOR)
 *   - escritório ABC + relação ATIVA + grant com todas as permissões
 *   - 2 documentos, 1 solicitação
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import AppDataSource from '../../../src/database/typeorm.config';

const T = '7d000000-0000-4000-8000-00000000d001';
const ADMIN = '7d000000-0000-4000-8000-00000000d002';
const CONTADOR = '7d000000-0000-4000-8000-00000000d003';
const FIRM = '7d000000-0000-4000-8000-00000000d004';
const ACC_USER = '7d000000-0000-4000-8000-00000000d005';
const CNPJ = '11444777000161';
const EMAIL_ADMIN = 'portal-demo-admin@techdriver.com.br';
const EMAIL_CONT = 'portal-demo-contador@abc.test';
const ANO = 2026, MES = 7;

async function drop(db: any) {
  for (const tbl of ['accounting_exports', 'accounting_packages', 'accounting_requests', 'accounting_invites',
    'accounting_user_grants', 'accounting_firm_tenants', 'controladoria_lancamentos', 'audit_logs',
    'wallet_transactions', 'wallets']) {
    await db.query(`DELETE FROM ${tbl} WHERE tenant_id = $1`, [T]).catch(() => {});
  }
  await db.query(`DELETE FROM accounting_users WHERE id = $1`, [ACC_USER]).catch(() => {});
  await db.query(`DELETE FROM accounting_firms WHERE id = $1`, [FIRM]).catch(() => {});
  await db.query(`DELETE FROM users WHERE id IN ($1,$2)`, [ADMIN, CONTADOR]).catch(() => {});
  await db.query(`DELETE FROM tenants WHERE id = $1`, [T]).catch(() => {});
  console.log('[gate73] cenário demo removido.');
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  try {
    await drop(db);
    if (process.argv.includes('--drop')) return;

    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,'Portal Contábil DEMO','portal-contabil-demo','demo@x.test','ATIVO','Catanduva DEMO','SP',now(),now())`, [T]);

    const hAdmin = await argon2.hash('Demo!Portal2026', { type: argon2.argon2id });
    const hCont = await argon2.hash('Demo!Contador2026', { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'Admin Demo',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [ADMIN, T, EMAIL_ADMIN, hAdmin]);
    await db.query(`INSERT INTO users (id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,'João Contador DEMO',$2,$3,'CONTADOR','ATIVO',false,now(),now())`, [CONTADOR, EMAIL_CONT, hCont]);

    // receita real na Controladoria (comissão retida) + 1 despesa manual
    const wid = '7d000000-0000-4000-8000-0000000dda01';
    await db.query(`INSERT INTO wallets (id,owner_id,owner_type,tenant_id,balance,balance_blocked) VALUES ($1,$2,'TENANT',$3,0,0)`, [wid, T, T]);
    await db.query(`INSERT INTO wallet_transactions (id,wallet_id,tenant_id,type,amount,balance_after,status,reference_id,description,created_at)
      VALUES ('7d000000-0000-4000-8000-0000000dda02',$1,$2,'COMISSAO',18540.90,18540.90,'CONCLUIDO','7d000000-0000-4000-8000-0000000dda03','demo','${ANO}-0${MES}-08 10:00:00')`, [wid, T]);
    await db.query(`INSERT INTO controladoria_lancamentos (tenant_id,tipo,descricao,categoria,valor,data)
      VALUES ($1,'DESPESA','Aluguel do escritório (demo)','Operacional',3200.00,'${ANO}-0${MES}-05')`, [T]);
    await db.query(`INSERT INTO controladoria_lancamentos (tenant_id,tipo,descricao,categoria,valor,data)
      VALUES ($1,'RECEITA','Serviço avulso (demo)','Outras',900.00,'${ANO}-0${MES}-12')`, [T]);

    // escritório + relação + grant
    const perm = JSON.stringify({
      controladoria: { view: true }, documentos: { view: true, download: true },
      solicitacoes: { view: true, create: true }, pacotes: { view: true, create: true },
      exportacoes: { view: true, create: true, download: true }, auditoria: { view: true },
    });
    await db.query(`INSERT INTO accounting_firms (id,tenant_id,razao_social,nome_fantasia,cnpj,telefone_comercial,whatsapp,email_principal,logradouro,numero,bairro,cidade,estado,responsavel_nome,responsavel_cpf,responsavel_crc,responsavel_telefone,responsavel_whatsapp,responsavel_email,status,created_at)
      VALUES ($1,$2,'ABC Contabilidade LTDA','ABC Contabilidade','${CNPJ}','1','1','abc@c.test','r','1','b','Catanduva','SP','João','000','SP-1','1','1','${EMAIL_CONT}','ATIVO',now())`, [FIRM, T]);
    await db.query(`INSERT INTO accounting_firm_tenants (accounting_firm_id,tenant_id,status,permissoes,ativo_em)
      VALUES ($1,$2,'ATIVO',$3::jsonb,now())`, [FIRM, T, perm]);
    await db.query(`INSERT INTO accounting_users (id,tenant_id,escritorio_id,nome,cargo,email,status,user_id,created_at)
      VALUES ($1,NULL,$2,'João Contador DEMO','CONTADOR',$3,'ATIVO',$4,now())`, [ACC_USER, FIRM, EMAIL_CONT, CONTADOR]);
    await db.query(`INSERT INTO accounting_user_grants (accounting_user_id,tenant_id,permissoes) VALUES ($1,$2,$3::jsonb)`, [ACC_USER, T, perm]);

    // documentos + solicitação
    await db.query(`INSERT INTO accounting_documents (tenant_id,nome,categoria,arquivo,tipo_arquivo,tamanho_bytes,autor,franquia_nome,status,created_at)
      VALUES ($1,'Balancete 07-2026.pdf','Balancetes','data:application/pdf;base64,JVBERi0xLjQK','pdf',1200,'Admin Demo','Portal Contábil DEMO','ENVIADO',now())`, [T]);
    await db.query(`INSERT INTO accounting_documents (tenant_id,nome,categoria,arquivo,tipo_arquivo,tamanho_bytes,autor,franquia_nome,status,created_at)
      VALUES ($1,'Guias DAS 07-2026.pdf','Guias','data:application/pdf;base64,JVBERi0xLjQK','pdf',800,'Admin Demo','Portal Contábil DEMO','ENVIADO',now())`, [T]);
    await db.query(`INSERT INTO accounting_requests (tenant_id,accounting_firm_id,accounting_user_id,assunto,descricao,periodo,prioridade,status,historico,created_at)
      VALUES ($1,$2,$3,'Extrato bancário de julho','Preciso do extrato completo da conta corrente para conciliação.','2026-07','ALTA','OPEN',
        '[{"em":"2026-08-01T12:00:00Z","autorTipo":"CONTADOR","autorId":null,"texto":"Solicitação criada","statusApos":"OPEN"}]'::jsonb, now())`, [T, FIRM, ACC_USER]);

    console.log('[gate73] cenário demo criado:');
    console.log(`  Painel Master (franquia):  ${EMAIL_ADMIN} / Demo!Portal2026`);
    console.log(`  Portal Contábil (contador): ${EMAIL_CONT} / Demo!Contador2026`);
    console.log(`  Período com dados: ${MES}/${ANO}`);
  } finally {
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
