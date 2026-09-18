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
  // Remediação Central de Atendimento (2026-09) — papel funcional do OPERADOR
  // da Central. Escopo de franquia (travado no próprio tenant, como
  // TENANT_ADMIN/MANAGER): opera a Central de Atendimento (nova solicitação,
  // fila, agendadas, clientes frequentes, histórico) e NADA MAIS. RolesGuard
  // barra em qualquer outro controller por ausência do papel em @Roles().
  ATTENDANT = 'ATTENDANT',
  DRIVER = 'DRIVER',
  PASSENGER = 'PASSENGER',
}

export const MASTER_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN];
export const ADMIN_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.SUPPORT_ADMIN, Role.AUDITOR_ADMIN];

// Operadores da Central de Atendimento: papéis Matriz (agem em nome de uma
// franquia via ?tenantId=) + papéis de franquia + o papel dedicado ATTENDANT.
export const CENTRAL_ATENDIMENTO_ROLES = [
  Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.SUPPORT_ADMIN, Role.ATTENDANT,
];

// Auditoria Central de Comunicação (2026-09) — `messaging.controller.ts` não
// tinha NENHUM `@Roles()` antes disto: qualquer papel autenticado, incluindo
// DRIVER/PASSENGER, conseguia criar conversas/grupos e falar com qualquer
// funcionário via chamada direta à API. É um canal de comunicação CORPORATIVA
// (Matriz, franquias, departamentos) — não o canal de suporte do
// motorista/passageiro (esse, quando existir, é `POST .../conversations/support`,
// deixado com `@AllowAnyAuthenticated()` de propósito). CONTADOR fica de fora
// também — seu escopo é só leitura financeira do módulo Contabilidade.
export const CENTRAL_COMUNICACAO_ROLES = [
  Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.SUPPORT_ADMIN, Role.AUDITOR_ADMIN,
  Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE, Role.ATTENDANT,
];
