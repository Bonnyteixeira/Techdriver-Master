import { ForbiddenException } from '@nestjs/common';
import { ADMIN_ROLES, MASTER_ROLES, Role } from '../../roles/roles.enum';

export interface ScopedRequester {
  role: Role | string;
  tenantId?: string | null;
  sub?: string;
}

interface ResolveOpts {
  /**
   * Quais papéis podem escolher o tenant livremente (via ?tenantId=) ou operar
   * em escopo de rede (tenantId indefinido). Default: ADMIN_ROLES (papéis Matriz).
   * Módulos com dado sensível (RH, contabilidade) devem passar MASTER_ROLES.
   */
  adminRoles?: readonly (Role | string)[];
}

/**
 * RBAC Closure Audit (item 3 §10) — resolução de escopo de tenant FAIL-CLOSED,
 * padrão único para todos os controllers.
 *
 *  • papel "Matriz" (adminRoles): retorna o tenantId do parâmetro, ou `undefined`
 *    (escopo de rede) quando omitido.
 *  • papel de franquia COM tenantId no token: retorna esse tenantId (o parâmetro
 *    é ignorado — franquia nunca inspeciona outro tenant).
 *  • papel de franquia SEM tenantId: `ForbiddenException` — NUNCA cai no fallback
 *    silencioso `?? undefined` que devolvia a rede inteira.
 */
export function resolveTenantScope(
  requester: ScopedRequester,
  tenantIdParam?: string | null,
  opts: ResolveOpts = {},
): string | undefined {
  const adminRoles = opts.adminRoles ?? ADMIN_ROLES;
  if (adminRoles.includes(requester.role as Role)) {
    return tenantIdParam || undefined;
  }
  if (requester.tenantId) return requester.tenantId;
  throw new ForbiddenException('Usuário sem operação (tenant) vinculada — acesso negado');
}

/** Variante que devolve `null` em vez de `undefined` para o escopo de rede
 *  (alguns services/queries esperam `null`). Mesmas regras fail-closed. */
export function resolveTenantScopeOrNull(
  requester: ScopedRequester,
  tenantIdParam?: string | null,
  opts: ResolveOpts = {},
): string | null {
  return resolveTenantScope(requester, tenantIdParam, opts) ?? null;
}

/**
 * Verificação de posse de recurso endereçado por :id (defesa contra IDOR).
 * Papel "Matriz" (adminRoles) passa direto; papel de franquia só acessa
 * recurso do próprio tenant. Um recurso global (tenantId null/undefined) só
 * pode ser tocado por papel Matriz. Fail-closed.
 */
export function assertTenantAccess(
  resourceTenantId: string | null | undefined,
  requester: ScopedRequester,
  opts: ResolveOpts = {},
): void {
  const adminRoles = opts.adminRoles ?? ADMIN_ROLES;
  if (adminRoles.includes(requester.role as Role)) return;
  const rid = resourceTenantId ?? null;
  if (rid === null || rid !== (requester.tenantId ?? null)) {
    throw new ForbiddenException('Acesso negado a recurso de outra operação (tenant)');
  }
}

export { ADMIN_ROLES, MASTER_ROLES };
