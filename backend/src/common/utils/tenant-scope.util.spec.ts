import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { assertValidTenantIdParam, resolveTenantScope, resolveTenantScopeOrNull } from './tenant-scope.util';
import { Role, MASTER_ROLES } from '../../roles/roles.enum';

// Franquia é sempre travada no próprio `requester.tenantId` (nunca vem da
// query), então esses valores não passam pela validação de formato — só
// UUIDs "de query" (papel Matriz) precisam ser válidos de verdade.
const T_ALVO = '11111111-1111-4111-8111-111111111111';
const T_X = '22222222-2222-4222-8222-222222222222';

// RBAC Closure Audit — item 3 §10: helper único de escopo de tenant, fail-CLOSED.
describe('resolveTenantScope', () => {
  it('papel Matriz + tenantId na query → usa a query', () => {
    expect(resolveTenantScope({ role: Role.MASTER_ADMIN, tenantId: null }, T_ALVO)).toBe(T_ALVO);
  });

  it('papel Matriz sem query → escopo de rede (undefined)', () => {
    expect(resolveTenantScope({ role: Role.SUPER_ADMIN, tenantId: null })).toBeUndefined();
  });

  it('papel funcional global (AUDITOR_ADMIN) é admin por padrão (ADMIN_ROLES)', () => {
    expect(resolveTenantScope({ role: Role.AUDITOR_ADMIN, tenantId: null }, T_X)).toBe(T_X);
  });

  it('papel de franquia é SEMPRE travado no próprio tenant (query ignorada, mesmo query malformada)', () => {
    expect(resolveTenantScope({ role: Role.TENANT_ADMIN, tenantId: 't-meu' }, 'nao-e-um-uuid')).toBe('t-meu');
    expect(resolveTenantScope({ role: Role.FRANCHISEE, tenantId: 't-meu' }, 'nao-e-um-uuid')).toBe('t-meu');
  });

  it('FAIL-CLOSED: papel não-admin sem tenant vinculado → ForbiddenException (antes: escopo de rede)', () => {
    expect(() => resolveTenantScope({ role: Role.MANAGER, tenantId: null })).toThrow(ForbiddenException);
    expect(() => resolveTenantScope({ role: Role.TENANT_ADMIN, tenantId: undefined }, T_X)).toThrow(ForbiddenException);
  });

  it('opts.adminRoles=MASTER_ROLES: papel funcional deixa de ser admin e cai no fail-closed', () => {
    expect(() => resolveTenantScope({ role: Role.FINANCIAL_ADMIN, tenantId: null }, T_X, { adminRoles: MASTER_ROLES }))
      .toThrow(ForbiddenException);
    expect(resolveTenantScope({ role: Role.MASTER_ADMIN, tenantId: null }, T_X, { adminRoles: MASTER_ROLES })).toBe(T_X);
  });

  it('resolveTenantScopeOrNull espelha o comportamento devolvendo null no lugar de undefined', () => {
    expect(resolveTenantScopeOrNull({ role: Role.MASTER_ADMIN, tenantId: null })).toBeNull();
    expect(resolveTenantScopeOrNull({ role: Role.TENANT_ADMIN, tenantId: 't-meu' })).toBe('t-meu');
    expect(() => resolveTenantScopeOrNull({ role: Role.DRIVER, tenantId: null })).toThrow(ForbiddenException);
  });
});

// GATE IA & INSIGHTS (segurança) — achado real: tenantId malformado vindo de
// um papel Matriz batia direto numa coluna uuid do Postgres e virava 500 (erro
// de driver, não de validação). Deliberadamente NÃO embutido dentro de
// `resolveTenantScope` (quebraria dezenas de suítes fora do escopo do gate que
// usam tenantId fake tipo 't1' só pra exercitar o ramo Matriz/franquia, nunca
// uma query real) — cada controller cujo `?tenantId=` alimenta uma query
// contra coluna uuid chama esta função explicitamente, só para papéis Matriz.
describe('assertValidTenantIdParam', () => {
  it('undefined/null/vazio não lança (parâmetro opcional)', () => {
    expect(() => assertValidTenantIdParam(undefined)).not.toThrow();
    expect(() => assertValidTenantIdParam(null)).not.toThrow();
    expect(() => assertValidTenantIdParam('')).not.toThrow();
  });

  it('UUID válido não lança', () => {
    expect(() => assertValidTenantIdParam(T_ALVO)).not.toThrow();
  });

  it('valor não-UUID lança BadRequestException (nunca vira query SQL)', () => {
    expect(() => assertValidTenantIdParam('nao-e-um-uuid')).toThrow(BadRequestException);
    expect(() => assertValidTenantIdParam("' OR 1=1;--")).toThrow(BadRequestException);
  });
});
