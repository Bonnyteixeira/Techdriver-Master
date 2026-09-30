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
//  ⚠️ Imutável depois de usado em migration: mudar este arquivo muda o que
//  migrations antigas fazem num banco novo. Mudança de regra = nova função.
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
  /**
   * Só a tabela users: DRIVER/PASSENGER não leem a conta de outro usuário do
   * MESMO papel (passageiro não vê passageiro), mas leem a do outro papel da
   * corrida. Policy restritiva `rls_posse` sobre app_rls_posse_usuario_ok
   * (criada na migration do Lote 2).
   */
  posseUsuario?: boolean;
}

const IDENT = /^[a-z_][a-z0-9_]*$/;

export function sqlPoliticas(p: PoliticaTabela): string[] {
  if (!IDENT.test(p.tabela) || (p.posse && !IDENT.test(p.posse.coluna)) || (p.proprioUsuario && !IDENT.test(p.proprioUsuario))) throw new Error(`identificador inválido: ${p.tabela}`);
  const col = p.tenantTexto ? `app_uuid_ou_nulo(tenant_id)` : 'tenant_id';
  const sql = [
    `ALTER TABLE ${p.tabela} ENABLE ROW LEVEL SECURITY`,
    `ALTER TABLE ${p.tabela} FORCE ROW LEVEL SECURITY`,
    `DROP POLICY IF EXISTS rls_tenant_isolation ON ${p.tabela}`,
    `CREATE POLICY rls_tenant_isolation ON ${p.tabela} USING (app_rls_tenant_ok(${col})) WITH CHECK (app_rls_tenant_ok(${col}))`,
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
    sql.push(`CREATE POLICY rls_posse ON ${p.tabela} AS RESTRICTIVE USING (app_rls_posse_ok(${p.posse.coluna}, '${p.posse.papel}')) WITH CHECK (app_rls_posse_ok(${p.posse.coluna}, '${p.posse.papel}'))`);
  }
  if (p.posseUsuario) {
    sql.push(`CREATE POLICY rls_posse ON ${p.tabela} AS RESTRICTIVE USING (app_rls_posse_usuario_ok(id, role::text)) WITH CHECK (app_rls_posse_usuario_ok(id, role::text))`);
  }
  if (p.proprioUsuario) {
    sql.push(`CREATE POLICY rls_proprio_usuario ON ${p.tabela} FOR SELECT USING (${p.proprioUsuario} = app_current_user())`);
  }
  return sql;
}

export function sqlRemoverPoliticas(tabela: string): string[] {
  if (!IDENT.test(tabela)) throw new Error(`identificador inválido: ${tabela}`);
  return [
    `DROP POLICY IF EXISTS rls_posse ON ${tabela}`,
    `DROP POLICY IF EXISTS rls_proprio_usuario ON ${tabela}`,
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
