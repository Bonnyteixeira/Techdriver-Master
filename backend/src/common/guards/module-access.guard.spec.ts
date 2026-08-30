import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ModuleAccessGuard } from './module-access.guard';
import { TenantsService } from '../../tenants/tenants.service';
import { UsersService } from '../../users/users.service';
import { Role } from '../../roles/roles.enum';

// Cobre a extensão de @RequireModule('a') -> @RequireModule('a', 'b') (OR-gating),
// feita pra a Central de Inteligência Urbana reusar GET /geofences e
// GET /corridas/heatmap sem duplicar endpoint — ver ROADMAP.md.

const franquiaTenantId = 'tenant-A';

function makeContext(user: any, moduleIds: string[] | undefined): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as any as ExecutionContext;
}

describe('ModuleAccessGuard — OR-gating de @RequireModule', () => {
  let guard: ModuleAccessGuard;
  let reflector: { getAllAndOverride: jest.Mock };
  let tenantsService: { findOne: jest.Mock };
  let usersService: { findOne: jest.Mock };

  beforeEach(() => {
    reflector = { getAllAndOverride: jest.fn() };
    tenantsService = { findOne: jest.fn() };
    usersService = { findOne: jest.fn().mockResolvedValue({ permissoes: null }) };
    guard = new ModuleAccessGuard(reflector as unknown as Reflector, tenantsService as unknown as TenantsService, usersService as unknown as UsersService);
  });

  const user = { sub: 'user-1', role: Role.TENANT_ADMIN, tenantId: franquiaTenantId };

  it('libera quando nenhum @RequireModule está declarado', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    const ctx = makeContext(user, undefined);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('comportamento de 1 único id continua igual (sem regressão)', async () => {
    reflector.getAllAndOverride.mockReturnValue(['cercas-geograficas']);
    tenantsService.findOne.mockResolvedValue({ enabledModules: { 'cercas-geograficas': { habilitado: false } } });
    const ctx = makeContext(user, ['cercas-geograficas']);
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('passa (OR) quando só o segundo id está habilitado', async () => {
    reflector.getAllAndOverride.mockReturnValue(['cercas-geograficas', 'central-inteligencia-urbana']);
    tenantsService.findOne.mockResolvedValue({
      enabledModules: {
        'cercas-geograficas': { habilitado: false },
        'central-inteligencia-urbana': { habilitado: true },
      },
    });
    const ctx = makeContext(user, ['cercas-geograficas', 'central-inteligencia-urbana']);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('bloqueia quando nenhum dos dois ids está habilitado', async () => {
    reflector.getAllAndOverride.mockReturnValue(['cercas-geograficas', 'central-inteligencia-urbana']);
    tenantsService.findOne.mockResolvedValue({
      enabledModules: {
        'cercas-geograficas': { habilitado: false },
        'central-inteligencia-urbana': { habilitado: false },
      },
    });
    const ctx = makeContext(user, ['cercas-geograficas', 'central-inteligencia-urbana']);
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('MASTER_ADMIN sempre passa, independente de enabledModules', async () => {
    reflector.getAllAndOverride.mockReturnValue(['central-inteligencia-urbana']);
    const admin = { sub: 'admin-1', role: Role.MASTER_ADMIN, tenantId: null };
    const ctx = makeContext(admin, ['central-inteligencia-urbana']);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('módulo core (categorias) passa mesmo desabilitado no enabledModules da franquia', async () => {
    reflector.getAllAndOverride.mockReturnValue(['categorias']);
    tenantsService.findOne.mockResolvedValue({ enabledModules: { categorias: { habilitado: false } } });
    const ctx = makeContext(user, ['categorias']);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('módulo core (categorias) passa mesmo com permissoes de cargo restritas sem ele', async () => {
    reflector.getAllAndOverride.mockReturnValue(['categorias']);
    tenantsService.findOne.mockResolvedValue({ enabledModules: {} });
    usersService.findOne.mockResolvedValue({ permissoes: { motoristas: { habilitado: true }, categorias: { habilitado: false } } });
    const ctx = makeContext(user, ['categorias']);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('DRIVER/PASSENGER sempre passam (ModuleAccessGuard não se aplica a papéis de app)', async () => {
    reflector.getAllAndOverride.mockReturnValue(['central-inteligencia-urbana']);
    const passageiro = { sub: 'p-1', role: Role.PASSENGER, tenantId: franquiaTenantId };
    const ctx = makeContext(passageiro, ['central-inteligencia-urbana']);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });
});
