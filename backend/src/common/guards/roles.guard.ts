import { Injectable, CanActivate, ExecutionContext, ForbiddenException, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../../roles/roles.enum';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { ALLOW_ANY_AUTHENTICATED_KEY } from '../decorators/allow-any-authenticated.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);
  // RBAC Closure Audit (item 4 §10): não repetir o WARN por handler.
  private static readonly avisados = new Set<string>();

  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      // RBAC Closure Audit (item 4 §10): rota sem @Roles precisa declarar
      // @AllowAnyAuthenticated() explicitamente. Sem nenhum dos dois, ainda
      // deixamos passar (compat), mas com um WARN — para não repetir RBAC-02/03
      // (um @Roles esquecido virando buraco silencioso).
      const explicito = this.reflector.getAllAndOverride<boolean>(ALLOW_ANY_AUTHENTICATED_KEY, [
        context.getHandler(),
        context.getClass(),
      ]);
      if (!explicito) {
        const id = `${context.getClass().name}.${context.getHandler().name}`;
        if (!RolesGuard.avisados.has(id)) {
          RolesGuard.avisados.add(id);
          this.logger.warn(
            `${id} está sob RolesGuard sem @Roles e sem @AllowAnyAuthenticated() — ` +
              `defina um dos dois (RBAC Closure Audit §10 item 4).`,
          );
        }
      }
      return true;
    }

    const { user } = context.switchToHttp().getRequest();

    if (!user) throw new ForbiddenException('Acesso não autorizado');

    const hasRole = requiredRoles.some((role) => user.role === role);
    if (!hasRole) throw new ForbiddenException('Você não tem permissão para acessar este recurso');

    return true;
  }
}
