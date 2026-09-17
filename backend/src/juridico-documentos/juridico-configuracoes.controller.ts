import { BadRequestException, Controller, Get, Patch, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JuridicoConfiguracoesService } from './juridico-configuracoes.service';
import { UpdateJuridicoConfiguracaoDto } from './dto/update-juridico-configuracao.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScope, assertValidTenantIdParam, ScopedRequester, ADMIN_ROLES } from '../common/utils/tenant-scope.util';

// Configuração operacional por tenant (janelas de alerta, retenção, limites
// de upload) — diferente da governança de Contratos (MASTER/SUPER only), aqui
// cada franquia administra a PRÓPRIA operação, mesmo padrão de outras telas
// de "Configurações" do Painel Master (Central de Suporte, etc.).
const JURIDICO_CONFIG_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];

@ApiTags('Juridico Configuracoes')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('juridico-contratos')
@Controller('juridico-configuracoes')
export class JuridicoConfiguracoesController {
  constructor(private readonly svc: JuridicoConfiguracoesService) {}

  @Get()
  @Roles(...JURIDICO_CONFIG_ROLES)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Configurações do módulo Jurídico — franquia só a própria; Matriz escolhe o tenant' })
  async get(@CurrentUser() user: ScopedRequester, @Query('tenantId') tenantId?: string) {
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(tenantId);
    const scope = resolveTenantScope(user, tenantId);
    if (!scope) throw new BadRequestException('Informe ?tenantId= para consultar as configurações de uma franquia específica.');
    const data = await this.svc.get(scope);
    return { success: true, data };
  }

  @Patch()
  @Roles(...JURIDICO_CONFIG_ROLES)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Atualizar configurações do módulo Jurídico' })
  async update(@CurrentUser() user: ScopedRequester & { sub: string }, @Body() dto: UpdateJuridicoConfiguracaoDto, @Query('tenantId') tenantId?: string) {
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(tenantId);
    const scope = resolveTenantScope(user, tenantId);
    if (!scope) throw new BadRequestException('Informe ?tenantId= para configurar uma franquia específica.');
    const data = await this.svc.update(scope, dto, user.sub);
    return { success: true, message: 'Configurações atualizadas', data };
  }
}
