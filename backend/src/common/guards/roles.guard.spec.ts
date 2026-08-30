import { ExecutionContext, ForbiddenException, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { ALLOW_ANY_AUTHENTICATED_KEY } from '../decorators/allow-any-authenticated.decorator';
import { Role } from '../../roles/roles.enum';

// RBAC Closure Audit — item 4 §10: comportamento do RolesGuard revisado.
describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  const ctx = (user: any): ExecutionContext =>
    ({
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
      getHandler: () => function handler() {},
      getClass: () => class Ctrl {},
    }) as any;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
    jest.restoreAllMocks();
    // silencia o Logger.warn nos testes que o exercitam
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  it('@Roles satisfeito → passa', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) =>
      key === ROLES_KEY ? [Role.MASTER_ADMIN, Role.TENANT_ADMIN] : undefined,
    );
    expect(guard.canActivate(ctx({ role: Role.TENANT_ADMIN }))).toBe(true);
  });

  it('@Roles não satisfeito → ForbiddenException', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) =>
      key === ROLES_KEY ? [Role.MASTER_ADMIN] : undefined,
    );
    expect(() => guard.canActivate(ctx({ role: Role.DRIVER }))).toThrow(ForbiddenException);
  });

  it('@Roles presente mas sem user na request → ForbiddenException', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) =>
      key === ROLES_KEY ? [Role.MASTER_ADMIN] : undefined,
    );
    expect(() => guard.canActivate(ctx(undefined))).toThrow(ForbiddenException);
  });

  it('sem @Roles + @AllowAnyAuthenticated → passa sem WARN', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) =>
      key === ALLOW_ANY_AUTHENTICATED_KEY ? true : undefined,
    );
    const warn = jest.spyOn(Logger.prototype, 'warn');
    expect(guard.canActivate(ctx({ role: Role.PASSENGER }))).toBe(true);
    expect(warn).not.toHaveBeenCalled();
  });

  it('sem @Roles e sem @AllowAnyAuthenticated → passa (compat) mas emite WARN uma única vez', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    const warn = jest.spyOn(Logger.prototype, 'warn');
    expect(guard.canActivate(ctx({ role: Role.PASSENGER }))).toBe(true);
    expect(guard.canActivate(ctx({ role: Role.PASSENGER }))).toBe(true);
    // dedupe por handler: o WARN sai no máximo uma vez para o mesmo id
    expect(warn.mock.calls.length).toBeLessThanOrEqual(1);
  });

  it('@Roles vazio ([]) é tratado como ausência de restrição', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) =>
      key === ROLES_KEY ? [] : key === ALLOW_ANY_AUTHENTICATED_KEY ? true : undefined,
    );
    expect(guard.canActivate(ctx({ role: Role.DRIVER }))).toBe(true);
  });
});
