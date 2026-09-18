import { ForbiddenException } from '@nestjs/common';
import { resolveHeatmapScope } from './heatmap.service';
import { Role } from '../roles/roles.enum';

// Gate Mapa de Calor Enterprise — o coração da garantia multi-tenant do módulo:
// o escopo NUNCA vem do cliente para papéis de franquia.
describe('resolveHeatmapScope', () => {
  it('MASTER_ADMIN sem tenantId → rede (isMaster)', () => {
    expect(resolveHeatmapScope({ role: Role.MASTER_ADMIN })).toEqual({ tenantId: undefined, isMaster: true });
  });

  it('MASTER_ADMIN com tenantId → filtra aquele tenant', () => {
    expect(resolveHeatmapScope({ role: Role.SUPER_ADMIN }, 't-1')).toEqual({ tenantId: 't-1', isMaster: true });
  });

  it.each([Role.FINANCIAL_ADMIN, Role.SUPPORT_ADMIN, Role.AUDITOR_ADMIN])('%s é tratado como Matriz (visão de rede)', (role) => {
    expect(resolveHeatmapScope({ role }).isMaster).toBe(true);
  });

  it.each([Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE, Role.DRIVER, Role.PASSENGER])(
    '%s é SEMPRE travado no tenant do JWT — ?tenantId= de outro é ignorado',
    (role) => {
      expect(resolveHeatmapScope({ role, tenantId: 'meu-tenant' }, 'tenant-de-outro')).toEqual({
        tenantId: 'meu-tenant',
        isMaster: false,
      });
    },
  );

  it('papel de franquia sem tenant vinculado → 403 (nunca cai em visão de rede)', () => {
    expect(() => resolveHeatmapScope({ role: Role.TENANT_ADMIN })).toThrow(ForbiddenException);
  });
});
