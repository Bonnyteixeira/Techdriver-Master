export enum Role {
  MASTER_ADMIN = 'MASTER_ADMIN',
  SUPER_ADMIN = 'SUPER_ADMIN',
  FINANCIAL_ADMIN = 'FINANCIAL_ADMIN',
  SUPPORT_ADMIN = 'SUPPORT_ADMIN',
  AUDITOR_ADMIN = 'AUDITOR_ADMIN',
  TENANT_ADMIN = 'TENANT_ADMIN',
  MANAGER = 'MANAGER',
  FRANCHISEE = 'FRANCHISEE',
  // GATE 7 — papel do ESCRITÓRIO DE CONTABILIDADE externo. Consumidor
  // autorizado das informações da franquia: NUNCA opera a franquia, nunca
  // fecha período, nunca altera dado financeiro. Só é aceito nas rotas de
  // leitura do módulo Contabilidade (accounting.controller) — RolesGuard
  // barra em qualquer outro controller por ausência do papel em @Roles().
  CONTADOR = 'CONTADOR',
  DRIVER = 'DRIVER',
  PASSENGER = 'PASSENGER',
}

export const MASTER_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN];
export const ADMIN_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.SUPPORT_ADMIN, Role.AUDITOR_ADMIN];
