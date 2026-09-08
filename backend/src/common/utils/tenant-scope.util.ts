import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ADMIN_ROLES, MASTER_ROLES, Role } from '../../roles/roles.enum';

// GATE IA & INSIGHTS (segurança) — achado real ao vivo: um papel Matriz
// mandando `?tenantId=` com um valor que não é UUID (ex.: `nao-e-um-uuid`, ou
// uma tentativa de injeção como `' OR 1=1;--`) chegava intacto até uma query
// SQL/TypeORM que compara contra uma coluna `uuid` — Postgres rejeita o cast
// ("invalid input syntax for type uuid") e o erro sobe como 500 genérico
// (o `HttpExceptionFilter` global já evita vazar stack/SQL no corpo da
// resposta, então não era uma fuga de dado — mas era um 500 por entrada do
// cliente, mal-classificado, exatamente onde deveria ser um 400 de validação).
//
// Deliberadamente NÃO chamado de dentro de `resolveTenantScope` — esse helper
// é consumido por dezenas de controllers/specs fora do escopo desta auditoria
// (tracking, billing-plans, geofences, audit-logs, operational-rules,
// driver-document-types...) com fixtures de teste que usam tenantId fake não-UUID
// (`'t1'`, `'tenant-x'`) só pra exercitar o ramo Matriz/franquia, nunca uma
// query real. Embuti-lo ali quebrava 22 suites inteiras fora do escopo do
// gate. Em vez disso, cada controller cujo `?tenantId=` de fato alimenta uma
// query contra coluna uuid (corridas, cities, controladoria, contracts,
// juridico-documentos, motoristas, veiculos, passageiros) chama esta função
// explicitamente antes de repassar o parâmetro adiante.
const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export function assertValidTenantIdParam(tenantId?: string | null): void {
  if (tenantId && !UUID_RE.test(tenantId)) {
    throw new BadRequestException('tenantId inválido — informe um UUID.');
  }
}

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
