import { QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  RLS Fase C — gerador ÚNICO das policies por tabela (ADR-0001).
//
//  Toda tabela com tenant_id recebe a mesma policy permissiva
//  `rls_tenant_isolation`, sobre o predicado `app_rls_tenant_ok(tenant_id)`
//  (migration 1700000178000): bypass declarado, OU o tenant do contexto, OU uma
//  franquia liberada pelos grants do CONTADOR. `tenant_id` NULL segue a decisão
//  explícita da tabela (`nulo`):
//
//    'privado'  linha de rede privada da Matriz — só com bypass (padrão)
//    'catalogo' catálogo/conteúdo de rede — policy extra SÓ de SELECT
//               (`rls_catalogo_leitura`): a franquia lê, nunca altera/apaga
//
//  Tabelas de POSSE (dado de UM motorista/passageiro: conta bancária, chave
//  Pix, cartão, endereço favorito...) ganham também a policy RESTRITIVA
//  `rls_posse`: quando quem pede tem o PAPEL dono da tabela, só a linha do
//  próprio perfil (calculado pelo banco a partir do usuário do JWT). O outro
//  papel da corrida (ex.: o motorista que finaliza e dispara a captura no
//  cartão do passageiro) continua no escopo do tenant — por desenho.
//
//  FORCE ROW LEVEL SECURITY em todas: o dono da tabela também obedece (o
//  migrator, superusuário, continua bypassando — migrations nunca quebram).
//
//  ⚠️ SEMÂNTICA imutável depois de usada em migration: mudar este arquivo
//  muda o que migrations antigas fazem num banco novo. Otimização com a mesma
//  semântica (ex.: 1700000180500, predicados em InitPlan) = nova migration que
//  reaplica as tabelas já cobertas; mudança de regra = nova função/opção.
// ─────────────────────────────────────────────────────────────────────────────

export interface PoliticaTabela {
  tabela: string;
  /** Decisão explícita sobre tenant_id NULL (só relevante se a coluna aceitar NULL). */
  nulo?: 'privado' | 'catalogo';
  /** Coluna do perfil dono da linha (motoristas.id / passageiros.id) e o papel dono. */
  posse?: { coluna: string; papel: 'DRIVER' | 'PASSENGER' };
  /** tenant_id em texto (varchar) em vez de uuid. */
  tenantTexto?: boolean;
  /**
   * Coluna com o users.id do dono da linha: o próprio usuário LÊ a linha mesmo
   * sem tenant (ex.: o login do escritório contábil, global, lendo o próprio
   * cadastro). Policy extra SÓ de SELECT (`rls_proprio_usuario`).
   */
  proprioUsuario?: string;
  /** Com proprioUsuario: o próprio usuário também ATUALIZA a linha (policy FOR UPDATE `rls_proprio_usuario_escrita`). */
  proprioUsuarioAtualiza?: boolean;
  /**
   * Só a tabela users: DRIVER/PASSENGER não leem a conta de outro usuário do
   * MESMO papel (passageiro não vê passageiro), mas leem a do outro papel da
   * corrida. Policy restritiva `rls_posse` sobre app_rls_posse_usuario_ok
   * (criada na migration do Lote 2).
   */
  posseUsuario?: boolean;
  /**
   * Linha de UM usuário (users.id na coluna): DRIVER/PASSENGER só LEEM as
   * próprias (policy restritiva FOR SELECT — também filtra os alvos de
   * UPDATE/DELETE). A gravação segue no escopo do tenant: o motorista que
   * chega grava a notificação do passageiro.
   */
  posseDeUsuario?: string;
  /**
   * Visibilidade por PARTICIPAÇÃO (conversas da Central de Comunicação, que
   * cruzam Matriz × franquias): o membro lê e atualiza a linha mesmo fora do
   * seu tenant. Policies permissivas `rls_participacao_leitura`/`_escrita`.
   */
  participacao?: { tabelaMembros: string; colunaReferencia: string; colunaUsuario: string };
  /**
   * Leituras extras por VÍNCULO (policy permissiva SÓ de SELECT
   * `rls_vinculo_leitura`): ex. o escritório contábil global é legível pela
   * franquia que ele atende e pelo próprio CONTADOR. SQL escrito na migration.
   */
  vinculoLeitura?: string;
}

const IDENT = /^[a-z_][a-z0-9_]*$/;

// ── Os predicados, escritos com SUBSELECTS escalares ────────────────────────
// Desempenho (medido em 2026-09-29, motoristas com 100 mil linhas de uma
// franquia): chamando as funções direto na policy, o Postgres reavalia
// current_setting() LINHA A LINHA — a listagem ia de 121 ms (sem RLS) para
// 327 ms. Com `(SELECT app_...())` cada GUC vira um InitPlan avaliado UMA vez
// por consulta: 146 ms, e `tenant_id = $initplan` volta a usar o índice (a
// contagem sem filtro caiu para 18 ms, index-only scan). Mesma semântica de
// app_rls_tenant_ok / app_rls_posse_ok / app_rls_posse_usuario_ok.
const TENANT_OK = (col: string) =>
  `((SELECT app_rls_bypass()) OR (${col} IS NOT NULL AND (${col} = (SELECT app_current_tenant()) OR ${col} = ANY ((SELECT app_grant_tenants())::uuid[]))))`;
const POSSE_OK = (col: string, papel: string) =>
  `((SELECT app_current_role()) <> '${papel}' OR ${col} = ANY ((SELECT app_owner_ids())::uuid[]))`;
const POSSE_USUARIO_OK = (uid: string, papelLinha: string) =>
  `((SELECT app_current_role()) NOT IN ('DRIVER', 'PASSENGER') OR ${papelLinha} <> (SELECT app_current_role()) OR ${uid} = (SELECT app_current_user()))`;
const USUARIO_ATUAL = '(SELECT app_current_user())';

export function sqlPoliticas(p: PoliticaTabela): string[] {
  if (!IDENT.test(p.tabela) || (p.posse && !IDENT.test(p.posse.coluna)) || (p.proprioUsuario && !IDENT.test(p.proprioUsuario))) throw new Error(`identificador inválido: ${p.tabela}`);
  const col = p.tenantTexto ? `app_uuid_ou_nulo(tenant_id)` : 'tenant_id';
  const sql = [
    `ALTER TABLE ${p.tabela} ENABLE ROW LEVEL SECURITY`,
    `ALTER TABLE ${p.tabela} FORCE ROW LEVEL SECURITY`,
    `DROP POLICY IF EXISTS rls_tenant_isolation ON ${p.tabela}`,
    `CREATE POLICY rls_tenant_isolation ON ${p.tabela} USING ${TENANT_OK(col)} WITH CHECK ${TENANT_OK(col)}`,
    // Catálogo de rede: policy SÓ de SELECT — permissivas somam por comando,
    // então a linha nula é legível mas nunca entra em UPDATE/DELETE/INSERT.
    `DROP POLICY IF EXISTS rls_catalogo_leitura ON ${p.tabela}`,
    `DROP POLICY IF EXISTS rls_posse ON ${p.tabela}`,
    `DROP POLICY IF EXISTS rls_proprio_usuario ON ${p.tabela}`,
  ];
  if (p.nulo === 'catalogo') {
    sql.push(`CREATE POLICY rls_catalogo_leitura ON ${p.tabela} FOR SELECT USING (tenant_id IS NULL)`);
  }
  if (p.posse) {
    const ok = POSSE_OK(p.posse.coluna, p.posse.papel);
    sql.push(`CREATE POLICY rls_posse ON ${p.tabela} AS RESTRICTIVE USING ${ok} WITH CHECK ${ok}`);
  }
  if (p.posseUsuario) {
    const ok = POSSE_USUARIO_OK('id', 'role::text');
    sql.push(`CREATE POLICY rls_posse ON ${p.tabela} AS RESTRICTIVE USING ${ok} WITH CHECK ${ok}`);
  }
  if (p.proprioUsuario) {
    sql.push(`CREATE POLICY rls_proprio_usuario ON ${p.tabela} FOR SELECT USING (${p.proprioUsuario} = ${USUARIO_ATUAL})`);
  }
  sql.push(`DROP POLICY IF EXISTS rls_proprio_usuario_escrita ON ${p.tabela}`);
  if (p.proprioUsuario && p.proprioUsuarioAtualiza) {
    const dono = `(${p.proprioUsuario} = ${USUARIO_ATUAL})`;
    sql.push(`CREATE POLICY rls_proprio_usuario_escrita ON ${p.tabela} FOR UPDATE USING ${dono} WITH CHECK ${dono}`);
  }
  if (p.posseDeUsuario) {
    if (!IDENT.test(p.posseDeUsuario)) throw new Error(`identificador inválido: ${p.posseDeUsuario}`);
    sql.push(`CREATE POLICY rls_posse ON ${p.tabela} AS RESTRICTIVE FOR SELECT USING ${POSSE_USUARIO_OK(p.posseDeUsuario, '(SELECT app_current_role())')}`);
  }
  sql.push(`DROP POLICY IF EXISTS rls_vinculo_leitura ON ${p.tabela}`);
  if (p.vinculoLeitura) sql.push(`CREATE POLICY rls_vinculo_leitura ON ${p.tabela} FOR SELECT USING (${p.vinculoLeitura})`);
  sql.push(`DROP POLICY IF EXISTS rls_participacao_leitura ON ${p.tabela}`, `DROP POLICY IF EXISTS rls_participacao_escrita ON ${p.tabela}`);
  if (p.participacao) {
    const { tabelaMembros: m, colunaReferencia: r, colunaUsuario: u } = p.participacao;
    if (![m, r, u].every((x) => IDENT.test(x))) throw new Error('identificador inválido em participacao');
    const membro = `EXISTS (SELECT 1 FROM ${m} mb WHERE mb.${r} = ${p.tabela}.id AND mb.${u} = ${USUARIO_ATUAL})`;
    sql.push(`CREATE POLICY rls_participacao_leitura ON ${p.tabela} FOR SELECT USING (${membro})`);
    sql.push(`CREATE POLICY rls_participacao_escrita ON ${p.tabela} FOR UPDATE USING (${membro}) WITH CHECK (${membro})`);
  }
  return sql;
}

export function sqlRemoverPoliticas(tabela: string): string[] {
  if (!IDENT.test(tabela)) throw new Error(`identificador inválido: ${tabela}`);
  return [
    `DROP POLICY IF EXISTS rls_posse ON ${tabela}`,
    `DROP POLICY IF EXISTS rls_proprio_usuario ON ${tabela}`,
    `DROP POLICY IF EXISTS rls_proprio_usuario_escrita ON ${tabela}`,
    `DROP POLICY IF EXISTS rls_participacao_leitura ON ${tabela}`,
    `DROP POLICY IF EXISTS rls_participacao_escrita ON ${tabela}`,
    `DROP POLICY IF EXISTS rls_vinculo_leitura ON ${tabela}`,
    `DROP POLICY IF EXISTS rls_catalogo_leitura ON ${tabela}`,
    `DROP POLICY IF EXISTS rls_tenant_isolation ON ${tabela}`,
    `ALTER TABLE ${tabela} NO FORCE ROW LEVEL SECURITY`,
    `ALTER TABLE ${tabela} DISABLE ROW LEVEL SECURITY`,
  ];
}

export async function aplicarPoliticas(qr: QueryRunner, tabelas: PoliticaTabela[]): Promise<void> {
  for (const t of tabelas) {
    const existe = await qr.query(`SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = $1`, [t.tabela]);
    if (!existe.length) throw new Error(`RLS: tabela ${t.tabela} não existe`);
    for (const s of sqlPoliticas(t)) await qr.query(s);
  }
}

export async function removerPoliticas(qr: QueryRunner, tabelas: PoliticaTabela[]): Promise<void> {
  for (const t of tabelas) for (const s of sqlRemoverPoliticas(t.tabela)) await qr.query(s);
}
