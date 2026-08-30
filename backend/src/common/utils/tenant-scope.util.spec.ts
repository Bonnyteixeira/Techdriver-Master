import { ForbiddenException } from '@nestjs/common';
import { resolveTenantScope, resolveTenantScopeOrNull } from './tenant-scope.util';
import { Role, MASTER_ROLES } from '../../roles/roles.enum';

// RBAC Closure Audit — item 3 §10: helper único de escopo de tenant, fail-CLOSED.
describe('resolveTenantScope', () => {
  it('papel Matriz + tenantId na query → usa a query', () => {
    expect(resolveTenantScope({ role: Role.MASTER_ADMIN, tenantId: null }, 't-alvo')).toBe('t-alvo');
  });

  it('papel Matriz sem query → escopo de rede (undefined)', () => {
    expect(resolveTenantScope({ role: Role.SUPER_ADMIN, tenantId: null })).toBeUndefined();
  });

  it('papel funcional global (AUDITOR_ADMIN) é admin por padrão (ADMIN_ROLES)', () => {
    expect(resolveTenantScope({ role: Role.AUDITOR_ADMIN, tenantId: null }, 't-x')).toBe('t-x');
  });

  it('papel de franquia é SEMPRE travado no próprio tenant (query ignorada)', () => {
    expect(resolveTenantScope({ role: Role.TENANT_ADMIN, tenantId: 't-meu' }, 't-outro')).toBe('t-meu');
    expect(resolveTenantScope({ role: Role.FRANCHISEE, tenantId: 't-meu' }, 't-outro')).toBe('t-meu');
  });

  it('FAIL-CLOSED: papel não-admin sem tenant vinculado → ForbiddenException (antes: escopo de rede)', () => {
    expect(() => resolveTenantScope({ role: Role.MANAGER, tenantId: null })).toThrow(ForbiddenException);
    expect(() => resolveTenantScope({ role: Role.TENANT_ADMIN, tenantId: undefined }, 't-x')).toThrow(ForbiddenException);
  });

  it('opts.adminRoles=MASTER_ROLES: papel funcional deixa de ser admin e cai no fail-closed', () => {
    expect(() => resolveTenantScope({ role: Role.FINANCIAL_ADMIN, tenantId: null }, 't-x', { adminRoles: MASTER_ROLES }))
      .toThrow(ForbiddenException);
    expect(resolveTenantScope({ role: Role.MASTER_ADMIN, tenantId: null }, 't-x', { adminRoles: MASTER_ROLES })).toBe('t-x');
  });

  it('resolveTenantScopeOrNull espelha o comportamento devolvendo null no lugar de undefined', () => {
    expect(resolveTenantScopeOrNull({ role: Role.MASTER_ADMIN, tenantId: null })).toBeNull();
    expect(resolveTenantScopeOrNull({ role: Role.TENANT_ADMIN, tenantId: 't-meu' })).toBe('t-meu');
    expect(() => resolveTenantScopeOrNull({ role: Role.DRIVER, tenantId: null })).toThrow(ForbiddenException);
  });
});
