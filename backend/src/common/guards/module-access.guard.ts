import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TenantsService } from '../../tenants/tenants.service';
import { UsersService } from '../../users/users.service';
import { REQUIRE_MODULE_KEY } from '../decorators/require-module.decorator';
import { ADMIN_ROLES, Role } from '../../roles/roles.enum';

// Módulos que TODA franquia precisa ter para operar — não são recurso opcional do
// wizard. `categorias` entra aqui porque a homologação da franquia é bloqueada
// enquanto não existir "≥1 categoria de corrida ativa" (TenantsService
// .getActivationReadiness) e essa configuração é feita no painel da própria
// franquia; deixar o wizard/preset desabilitar `categorias` deixava a unidade
// impossível de ativar (o franqueado abria o formulário, salvava e tomava 403,
// sem nunca conseguir criar a categoria exigida). Mesma filosofia de
// dashboard-corporativo / gestao-operacional, que também não são gated.
const MODULOS_SEMPRE_LIBERADOS = new Set(['categorias']);

// Aplica o que foi configurado no wizard de franquia (etapa "Módulos & Permissões",
// persistido em `Tenant.enabledModules`) e, em cima disso, as permissões individuais
// da conta (User.permissoes — carregadas de um AdminCargo no cadastro, ver
// backend/src/admin-cargos). Papéis de Matriz (ADMIN_ROLES) sempre passam — a
// restrição de módulo é só para o pessoal da própria franquia (TENANT_ADMIN,
// MANAGER, FRANCHISEE). Franquias sem `enabledModules` configurado (objeto vazio —
// legado ou nunca passou pelo wizard) liberam tudo no nível de tenant, e contas sem
// `permissoes` configurada (null/vazio — a maioria hoje, já que é opcional) liberam
// tudo no nível de usuário, para não quebrar tenants/contas existentes.
@Injectable()
export class ModuleAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenantsService: TenantsService,
    private readonly usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const moduleIds = this.reflector.getAllAndOverride<string[]>(REQUIRE_MODULE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!moduleIds || moduleIds.length === 0) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user;
    if (!user) return true; // JwtAuthGuard já barra antes deste guard rodar

    if (ADMIN_ROLES.includes(user.role)) return true;
    // `enabledModules` configura os módulos opcionais do Painel Master para a
    // equipe da operação. Ele não pode impedir o motorista de consultar os
    // próprios dados obrigatórios no app (documentos, veículo, carteira etc.).
    // Isso também deixa a implementação consistente com o escopo descrito
    // acima: a restrição é para TENANT_ADMIN/MANAGER/FRANCHISEE.
    if (user.role === Role.DRIVER || user.role === Role.PASSENGER) return true;
    if (!user.tenantId) return true;

    // Módulo core (ex.: `categorias`) — sempre liberado, nem `enabledModules` da
    // franquia nem `permissoes` do cargo podem bloquear (ver constante acima).
    if (moduleIds.some((id) => MODULOS_SEMPRE_LIBERADOS.has(id))) return true;

    const tenant = await this.tenantsService.findOne(user.tenantId).catch(() => null);
    if (tenant) {
      const enabledModules = tenant.enabledModules;
      if (enabledModules && Object.keys(enabledModules).length > 0) {
        const liberado = moduleIds.some((id) => enabledModules[id]?.habilitado);
        if (!liberado) {
          throw new ForbiddenException(`Módulo "${moduleIds.join('/')}" não está liberado para esta franquia. Solicite ativação à Matriz.`);
        }
      }
    }

    const fullUser = await this.usersService.findOne(user.sub).catch(() => null);
    const permissoes: Record<string, { habilitado: boolean; itens: Record<string, boolean> }> | null | undefined = fullUser?.permissoes;
    // Só passa a restringir se PELO MENOS UM módulo estiver de fato habilitado —
    // um objeto com todas as chaves em `habilitado: false` (ex.: árvore de
    // permissões nunca tocada no formulário) não deve travar a conta inteira.
    const temRestricaoAtiva = !!permissoes && Object.values(permissoes).some((m) => m?.habilitado);
    if (temRestricaoAtiva && permissoes) {
      const liberado = moduleIds.some((id) => permissoes[id]?.habilitado);
      if (!liberado) {
        throw new ForbiddenException(`Módulo "${moduleIds.join('/')}" não está liberado para o seu cargo. Solicite ajuste ao administrador.`);
      }
    }

    return true;
  }
}
