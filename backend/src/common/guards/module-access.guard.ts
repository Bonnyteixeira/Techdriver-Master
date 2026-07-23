import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TenantsService } from '../../tenants/tenants.service';
import { REQUIRE_MODULE_KEY } from '../decorators/require-module.decorator';
import { ADMIN_ROLES } from '../../roles/roles.enum';

// Aplica o que foi configurado no wizard de franquia (etapa "Módulos & Permissões",
// persistido em `Tenant.enabledModules`). Papéis de Matriz (ADMIN_ROLES) sempre passam —
// a restrição de módulo é só para o pessoal da própria franquia (TENANT_ADMIN, MANAGER,
// FRANCHISEE). Franquias sem `enabledModules` configurado (objeto vazio — legado ou
// nunca passou pelo wizard) liberam tudo, para não quebrar tenants existentes.
@Injectable()
export class ModuleAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenantsService: TenantsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const moduleId = this.reflector.getAllAndOverride<string>(REQUIRE_MODULE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!moduleId) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user;
    if (!user) return true; // JwtAuthGuard já barra antes deste guard rodar

    if (ADMIN_ROLES.includes(user.role)) return true;
    if (!user.tenantId) return true;

    const tenant = await this.tenantsService.findOne(user.tenantId).catch(() => null);
    if (!tenant) return true;

    const enabledModules = tenant.enabledModules;
    if (!enabledModules || Object.keys(enabledModules).length === 0) return true;

    const config = enabledModules[moduleId];
    if (config?.habilitado) return true;

    throw new ForbiddenException(`Módulo "${moduleId}" não está liberado para esta franquia. Solicite ativação à Matriz.`);
  }
}
