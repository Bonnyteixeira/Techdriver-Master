import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { DynamicFaresService, RequestingUser } from './dynamic-fares.service';
import { CreateDynamicFareRuleDto, UpdateDynamicFareRuleDto } from './dto/dynamic-fare-rule.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { resolveTenantScope, MASTER_ROLES } from '../common/utils/tenant-scope.util';
import { Role } from '../roles/roles.enum';

const DYNAMIC_FARES_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];

@ApiTags('Tarifas Dinâmicas')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...DYNAMIC_FARES_ROLES)
@RequireModule('tarifas-dinamicas')
@Controller('dynamic-fares')
export class DynamicFaresController {
  constructor(private readonly svc: DynamicFaresService) {}

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  async list(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    // Preço/tarifa é do Franqueado: só papéis Matriz escolhem o tenant via
    // ?tenantId=; papel de franquia é travado no próprio tenant (fail-closed).
    const data = await this.svc.list(resolveTenantScope(user, tenantId, { adminRoles: MASTER_ROLES }));
    return { success: true, data };
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.findOne(id, user);
    return { success: true, data };
  }

  @Post()
  @ApiQuery({ name: 'tenantId', required: false })
  async create(
    @CurrentUser() user: RequestingUser,
    @Body() dto: CreateDynamicFareRuleDto,
    @Query('tenantId') tenantId?: string,
  ) {
    // Mesmo padrão de governança do list(): papel de franquia é sempre travado
    // no próprio tenant do JWT (o ?tenantId= / dto.tenantId é ignorado); só a
    // Matriz escolhe o tenant alvo. Antes isto era `@Post(':tenantId')` e um
    // tenant vazio na URL (ex.: sessão sem tenant) caía em 404 silencioso.
    const scoped = resolveTenantScope(user, tenantId ?? dto.tenantId, { adminRoles: MASTER_ROLES });
    if (!scoped) {
      throw new BadRequestException('Selecione a operação (tenantId) para a qual a regra dinâmica será criada.');
    }
    const data = await this.svc.create(scoped, dto, user);
    return { success: true, message: 'Regra criada com sucesso', data };
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateDynamicFareRuleDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.update(id, dto, user);
    return { success: true, message: 'Regra atualizada com sucesso', data };
  }

  @Patch(':id/toggle-active')
  async toggleActive(@Param('id') id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.toggleActive(id, user);
    return { success: true, message: 'Status atualizado', data };
  }

  @Post(':id/duplicate')
  async duplicate(@Param('id') id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.duplicate(id, user);
    return { success: true, message: 'Regra duplicada com sucesso', data };
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.remove(id, user);
    return { success: true, message: 'Regra removida' };
  }
}
