/* eslint-disable no-console */
// REMEDIAÇÃO CENTRAL DE ATENDIMENTO — prova concreta (Postgres real).
// Boota o AppModule inteiro contra o docker-compose e exercita os caminhos
// REAIS do módulo novo. Verifica os 5 CRÍTICOs da auditoria de 10/09/2026:
//
//   A-C1  atendimento persistido no Postgres (nunca localStorage)
//   A-C2  cliente frequente tenant-scoped
//   A-C3  a corrida entra no DispatchService (nunca aceite manual pela Central)
//   A-C4  passageiro avulso: sem e-mail sintético, sem User, sem consent LGPD
//   A-C5  canal só TELEFONE/WHATSAPP
//   + isolamento multi-tenant (IDOR), trilha de auditoria, dashboard real.
//
//   DB_HOST=localhost DB_PORT=5434 DB_USERNAME=techdriver DB_PASSWORD=... DB_NAME=techdriver_db \
//   REDIS_HOST=localhost REDIS_PORT=6379 \
//   npx ts-node -r tsconfig-paths/register scripts/audit/gate-central-atendimento/e2e.ts
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import { randomUUID } from 'crypto';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../../../src/app.module';
import { CentralAtendimentoService } from '../../../src/central-atendimento/central-atendimento.service';
import { PassageirosService } from '../../../src/passageiros/passageiros.service';
import { Role } from '../../../src/roles/roles.enum';
import { CanalAtendimento } from '../../../src/central-atendimento/entities/atendimento.entity';

let TA = '';
let TB = '';
let OP_A = '';
let CAT_A = '';
const checks: { nome: string; ok: boolean; detalhe?: string }[] = [];
const check = (nome: string, ok: boolean, detalhe?: string) => { checks.push({ nome, ok, detalhe }); console.error(`  [${ok ? 'OK ' : 'XX '}] ${nome}${detalhe ? ' — ' + detalhe : ''}`); };

async function seed(ds: DataSource) {
  TA = randomUUID(); TB = randomUUID();
  // "uma cidade = uma franquia" (regra oficial #4) — cada tenant numa cidade distinta.
  for (const [id, nome] of [[TA, 'Franquia A'], [TB, 'Franquia B']] as const) {
    await ds.query(
      `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,created_at,updated_at)
       VALUES ($1,$2,$3,'FRANQUIA',$4,'ATIVO',$5,'SP',now(),now())`,
      [id, nome, `ca-${id.slice(0, 8)}`, `ca-${id.slice(0, 8)}@x.test`, `Cidade ${id.slice(0, 8)}`],
    );
  }
  OP_A = randomUUID();
  await ds.query(
    `INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,created_at,updated_at)
     VALUES ($1,$2,'Operadora A',$3,'x','ATTENDANT','ATIVO',now(),now())`,
    [OP_A, TA, `op-${OP_A.slice(0, 8)}@x.test`],
  );
  CAT_A = randomUUID();
  await ds.query(
    `INSERT INTO service_categories
       (id,tenant_id,name,service_type,vehicle_type,base_fare,price_per_km,price_per_minute,minimum_fare,active,created_at,updated_at)
     VALUES ($1,$2,'Econômico','PASSENGER','CARRO',6,2.2,0.4,9,true,now(),now())`,
    [CAT_A, TA],
  );
}

async function limpar(ds: DataSource) {
  for (const t of [TA, TB]) {
    await ds.query(`DELETE FROM atendimentos WHERE tenant_id=$1`, [t]);
    await ds.query(`DELETE FROM clientes_frequentes WHERE tenant_id=$1`, [t]);
    await ds.query(`DELETE FROM configuracoes_central_atendimento WHERE tenant_id=$1`, [t]);
    await ds.query(`DELETE FROM corridas WHERE tenant_id=$1`, [t]);
    await ds.query(`DELETE FROM ride_events WHERE tenant_id=$1`, [t]).catch(() => undefined);
    await ds.query(`DELETE FROM passageiros WHERE tenant_id=$1`, [t]);
    await ds.query(`DELETE FROM service_categories WHERE tenant_id=$1`, [t]);
    await ds.query(`DELETE FROM audit_logs WHERE tenant_id=$1`, [t]).catch(() => undefined);
    await ds.query(`DELETE FROM users WHERE tenant_id=$1`, [t]);
    await ds.query(`DELETE FROM tenants WHERE id=$1`, [t]);
  }
}

const dtoBase = () => ({
  canal: CanalAtendimento.TELEFONE,
  clienteNome: 'Cliente Balcão',
  clienteTelefone: '(11) 98888-7777',
  categoriaId: CAT_A,
  origemEndereco: 'Rua A, 100', origemLat: -23.55, origemLng: -46.63,
  destinoEndereco: 'Rua B, 200', destinoLat: -23.57, destinoLng: -46.65,
  pagamentoMetodo: 'DINHEIRO' as const,
  tipo: 'IMEDIATA' as const,
});

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  const svc = app.get(CentralAtendimentoService);
  const paxSvc = app.get(PassageirosService);
  const ds = app.get(DataSource);

  try {
    await seed(ds);
    const opA = { role: Role.ATTENDANT, tenantId: TA, sub: OP_A, ip: '10.0.0.1' };
    const opB = { role: Role.TENANT_ADMIN, tenantId: TB, sub: randomUUID(), ip: '10.0.0.2' };

    // ── A-C4 — passageiro avulso ──────────────────────────────────────
    const pax = await paxSvc.findOrCreateAvulso({ tenantId: TA, nome: 'Cliente Balcão', telefone: '(11) 98888-7777' }, opA as any);
    const [paxRow] = await ds.query(`SELECT email, user_id, avulso, origem_cadastro FROM passageiros WHERE id=$1`, [pax.id]);
    check('A-C4 passageiro avulso sem e-mail sintético', paxRow.email === null, `email=${paxRow.email}`);
    check('A-C4 passageiro avulso sem User/login', paxRow.user_id === null);
    check('A-C4 flag avulso + origem CENTRAL_ATENDIMENTO', paxRow.avulso === true && paxRow.origem_cadastro === 'CENTRAL_ATENDIMENTO');
    const [{ n: consentN }] = await ds.query(`SELECT COUNT(*)::int n FROM consent_records WHERE user_id=$1`, [pax.id]).catch(() => [{ n: 0 }]);
    check('A-C4 nenhum consentimento LGPD automático', Number(consentN) === 0, `consents=${consentN}`);
    const pax2 = await paxSvc.findOrCreateAvulso({ tenantId: TA, nome: 'Cliente Balcão', telefone: '11988887777' }, opA as any);
    check('A-C4 dedupe (tenant,phone) reaproveita o cadastro', pax2.id === pax.id);
    const paxB = await paxSvc.findOrCreateAvulso({ tenantId: TB, nome: 'Outro', telefone: '11988887777' }, opB as any);
    check('A-C4 mesmo telefone em outro tenant cria cadastro próprio', paxB.id !== pax.id);

    // ── A-C1 / A-C3 — criarAtendimento ───────────────────────────────
    const at = await svc.criarAtendimento(dtoBase() as any, opA as any);
    const [atRow] = await ds.query(`SELECT * FROM atendimentos WHERE id=$1`, [at.id]);
    check('A-C1 atendimento persistido no Postgres', !!atRow && atRow.tenant_id === TA);
    check('A-C1 operador do JWT gravado no servidor', atRow.operador_user_id === OP_A);
    const [corridaRow] = await ds.query(`SELECT status, categoria_id, motoristas_convocados FROM corridas WHERE id=$1`, [at.corridaId]);
    check('A-C3 corrida real criada via CorridasService', !!corridaRow && corridaRow.categoria_id === CAT_A);
    check('A-C3 corrida entrou no fluxo de despacho (status != solta)',
      ['SOLICITADA', 'BUSCANDO_MOTORISTA'].includes(corridaRow.status), `status=${corridaRow.status}`);
    const [{ n: auditN }] = await ds.query(
      `SELECT COUNT(*)::int n FROM audit_logs WHERE tenant_id=$1 AND action='ATENDIMENTO_CRIADO' AND resource_id=$2`, [TA, at.id]);
    check('Fase 8 trilha de auditoria ATENDIMENTO_CRIADO', Number(auditN) === 1);

    // ── A-C2 / IDOR — isolamento multi-tenant ────────────────────────
    let vazou = false;
    const listaB = await svc.listarAtendimentos({ tenantId: TB } as any, opB as any);
    if (listaB.data.some((x: any) => x.id === at.id)) vazou = true;
    check('IDOR: tenant B NÃO enxerga atendimento do tenant A', !vazou);
    let bloqueado = false;
    try { await svc.cancelarAtendimento(at.id, { motivo: 'hack' }, opB as any); }
    catch { bloqueado = true; }
    check('IDOR: tenant B NÃO cancela atendimento do tenant A', bloqueado);

    // ── A-C5 — canal só TELEFONE/WHATSAPP ────────────────────────────
    check('A-C5 enum de canal só tem TELEFONE e WHATSAPP',
      JSON.stringify(Object.values(CanalAtendimento).sort()) === JSON.stringify(['TELEFONE', 'WHATSAPP']));
    // config: desabilita telefone → criarAtendimento por telefone deve falhar
    await svc.atualizarConfiguracao({ tenantId: TA, permitirTelefone: false } as any, opA as any);
    let canalBloqueado = false;
    try { await svc.criarAtendimento(dtoBase() as any, opA as any); }
    catch { canalBloqueado = true; }
    check('A-A4 config "permitirTelefone=false" tem EFEITO real', canalBloqueado);
    await svc.atualizarConfiguracao({ tenantId: TA, permitirTelefone: true } as any, opA as any);

    // ── Dashboard real ──────────────────────────────────────────────
    const dash = await svc.dashboard(TA, opA as any, '30 Dias');
    check('Fase 7 dashboard agrega dados reais (atendimentosHoje >= 1)', dash.indicadores.atendimentosHoje >= 1,
      `hoje=${dash.indicadores.atendimentosHoje}`);
    check('Fase 7 dashboard: canal TELEFONE presente na agregação',
      dash.solicitacoesPorCanal.some((c: any) => c.canal === 'TELEFONE'));

    // ── Export CSV auditado ─────────────────────────────────────────
    const csv = await svc.exportarCsv({ recurso: 'atendimentos' } as any, opA as any);
    check('A-A5 export CSV gera BOM UTF-8', csv.csv.charCodeAt(0) === 0xfeff);
    const [{ n: expN }] = await ds.query(
      `SELECT COUNT(*)::int n FROM audit_logs WHERE tenant_id=$1 AND action='EXPORTACAO_CSV'`, [TA]);
    check('A-A5 export CSV registra na trilha de auditoria', Number(expN) === 1);

    // ── Cliente frequente ───────────────────────────────────────────
    const cf = await svc.criarClienteFrequente(
      { nome: 'Recorrente', telefone: '11955554444', enderecoPrincipal: 'Av X, 1' } as any, opA as any);
    let cfBloqueado = false;
    try { await svc.atualizarClienteFrequente(cf.id, { nome: 'hack' } as any, opB as any); }
    catch { cfBloqueado = true; }
    check('A-C2 IDOR: tenant B NÃO edita cliente frequente do tenant A', cfBloqueado);
  } finally {
    await limpar(ds).catch((e) => console.error('cleanup:', e.message));
    await app.close();
  }

  const falhas = checks.filter((c) => !c.ok);
  console.error(`\nRESULTADO: ${checks.length - falhas.length}/${checks.length} verificações OK`);
  if (falhas.length) console.error('FALHAS:\n' + falhas.map((f) => '  - ' + f.nome).join('\n'));
  process.exit(falhas.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
