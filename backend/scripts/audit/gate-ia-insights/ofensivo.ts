/* eslint-disable no-console */
/**
 * TECHDRIVER — IA & INSIGHTS: prova ao vivo (API + PostgreSQL reais) da
 * correção de RBAC no Jurídico (backend/src/contracts e
 * backend/src/juridico-documentos) que bloqueava a IA & Insights (e a própria
 * tela de Jurídico & Contratos) pra qualquer usuário de franquia — 403 mudo
 * que o hook de insights mascarava como "nenhuma pendência".
 *
 *   DB_HOST=localhost DB_PORT=5434 API=http://localhost:3001/api/v1 \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate-ia-insights/ofensivo.ts
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import AppDataSource from '../../../src/database/typeorm.config';
import { randomUUID } from 'crypto';

const API = process.env.API || 'http://localhost:3001/api/v1';
const H = (t: string) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });
const j = async (r: Response) => ({ status: r.status, body: await r.json().catch(() => ({})) });
const get = (p: string, t: string) => fetch(`${API}${p}`, { headers: H(t) }).then(j);
const post = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'POST', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};

  const A = randomUUID(), B = randomUUID();
  const admA = randomUUID(), admB = randomUUID();
  const eAdmA = `giai-a-${admA.slice(0, 8)}@x.test`, eAdmB = `giai-b-${admB.slice(0, 8)}@x.test`;
  const PW = 'GiaiOfensivo!2026';

  const seedUser = async (id: string, email: string, role: string, tenantId: string | null) => {
    const h = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'GIAI',$3,$4,$5,'ATIVO',false,now(),now())`, [id, tenantId, email, h, role]);
  };

  const login = async (email: string): Promise<string | undefined> => {
    const r = await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) })).json() as any;
    return r?.data?.access_token;
  };

  try {
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`, [A, `GIAI-A-${A.slice(0, 8)}`, `giai-a-${A.slice(0, 8)}`, `${A.slice(0, 6)}@x.test`, `GIAI-A-${A.slice(0, 8)}`]);
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`, [B, `GIAI-B-${B.slice(0, 8)}`, `giai-b-${B.slice(0, 8)}`, `${B.slice(0, 6)}@x.test`, `GIAI-B-${B.slice(0, 8)}`]);
    await seedUser(admA, eAdmA, 'TENANT_ADMIN', A);
    await seedUser(admB, eAdmB, 'TENANT_ADMIN', B);

    // habilita o módulo pra ambas as franquias, senão ModuleAccessGuard barra antes do RBAC
    await db.query(`UPDATE tenants SET enabled_modules = $1 WHERE id IN ($2,$3)`, [
      JSON.stringify({ 'juridico-contratos': { habilitado: true, itens: {} } }), A, B,
    ]);

    const tA = await login(eAdmA), tB = await login(eAdmB);
    R['setup: TENANT_ADMIN A/B logam'] = !!tA && !!tB;
    if (!tA || !tB) throw new Error('sem token — abortando');

    // seed direto no banco (contrato + licença de A, e um contrato de B)
    const contratoA = randomUUID(), contratoB = randomUUID(), licencaA = randomUUID();
    await db.query(`INSERT INTO contracts (id,tenant_id,contract_type,contratado_nome,title,status,created_at,updated_at)
      VALUES ($1,$2,'Contrato de Franquia','Fornecedor GIAI','Contrato A',$3,now(),now())`, [contratoA, A, 'ATIVO']);
    await db.query(`INSERT INTO contracts (id,tenant_id,contract_type,contratado_nome,title,status,created_at,updated_at)
      VALUES ($1,$2,'Contrato de Franquia','Fornecedor GIAI','Contrato B',$3,now(),now())`, [contratoB, B, 'ATIVO']);
    await db.query(`INSERT INTO juridico_documentos (id,tenant_id,tipo,titulo,ativo,created_at,updated_at)
      VALUES ($1,$2,'LICENCA','Alvará A',true,now(),now())`, [licencaA, A]);

    // ══════════════════ 1) LEITURA DO PRÓPRIO TENANT — antes 403, agora 200 ══════════════════
    const listaContratosA = await get(`/contracts`, tA);
    R['LEITURA: TENANT_ADMIN A lista os próprios contratos (200, não 403)'] =
      listaContratosA.status === 200 && (listaContratosA.body?.data ?? []).some((c: any) => c.id === contratoA);

    const listaLicencasA = await get(`/juridico-documentos?tipo=LICENCA`, tA);
    R['LEITURA: TENANT_ADMIN A lista as próprias licenças (200, não 403)'] =
      listaLicencasA.status === 200 && (listaLicencasA.body?.data ?? []).some((l: any) => l.id === licencaA);

    const getContratoA = await get(`/contracts/${contratoA}`, tA);
    R['LEITURA: TENANT_ADMIN A lê o próprio contrato por id (200)'] = getContratoA.status === 200;

    // ══════════════════ 2) ISOLAMENTO MULTI-TENANT — franquia não vê o outro tenant ══════════════════
    const listaContratosAviaB = await get(`/contracts?tenantId=${A}`, tB);
    R['MT: TENANT_ADMIN B pedindo ?tenantId=A na listagem continua vendo só B (fail-closed)'] =
      listaContratosAviaB.status === 200 && !(listaContratosAviaB.body?.data ?? []).some((c: any) => c.id === contratoA);

    const getContratoAviaB = await get(`/contracts/${contratoA}`, tB);
    R['MT/IDOR: TENANT_ADMIN B lê contrato de A por id → 403'] = getContratoAviaB.status === 403;

    const getLicencaAviaB = await get(`/juridico-documentos/${licencaA}`, tB);
    R['MT/IDOR: TENANT_ADMIN B lê licença de A por id → 403'] = getLicencaAviaB.status === 403;

    // ══════════════════ 3) ESCRITA continua só-Matriz (governança centralizada, não regressão) ══════════════════
    const criaContratoComoFranquia = await post(`/contracts`, tA, {
      tenantId: A, contractType: 'Contrato de Franquia', contratadoNome: 'X', title: 'Tentativa Franquia',
      dataInicial: '2026-01-01', dataFinal: '2027-01-01', vinculacao: 'Franquia', renovacaoAutomatica: false,
    });
    R['ESCRITA: TENANT_ADMIN não pode criar contrato — governança continua só-Matriz (403)'] = criaContratoComoFranquia.status === 403;

    const criaLicencaComoFranquia = await post(`/juridico-documentos`, tA, { tenantId: A, tipo: 'LICENCA', titulo: 'Tentativa' });
    R['ESCRITA: TENANT_ADMIN não pode criar licença — governança continua só-Matriz (403)'] = criaLicencaComoFranquia.status === 403;
  } finally {
    printResults(R);
    await AppDataSource.destroy();
  }
}

function printResults(R: Record<string, boolean>) {
  const entries = Object.entries(R);
  const pass = entries.filter(([, v]) => v).length;
  for (const [k, v] of entries) console.log(`${v ? '✅' : '❌'} ${k}`);
  console.log(`\n${pass}/${entries.length} PASS`);
  if (pass !== entries.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error('ERRO FATAL:', e);
  process.exit(1);
});
