import { Controller, Get, Post, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ComunicadosService } from './comunicados.service';
import { CreateComunicadoDto } from './dto/comunicado.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { AllowAnyAuthenticated } from '../common/decorators/allow-any-authenticated.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

// RBAC-03 (RBAC Platform Review): LEITURA continua aberta a qualquer usuário
// autenticado (comunicado interno é pra todo mundo ver — mesmo espírito do
// chat), mas PUBLICAR e REMOVER passaram a exigir papel de gestão. Antes um
// DRIVER/PASSENGER publicava "comunicado oficial" falso e apagava qualquer
// comunicado (inclusive os de rede da Matriz) só sabendo o UUID.
const COMUNICADO_MGMT_ROLES = [
  Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE,
];

@ApiTags('Central de Comunicação — Comunicados')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('central-comunicacao')
@Controller('comunicados')
export class ComunicadosController {
  constructor(private readonly svc: ComunicadosService) {}

  @Get()
  @AllowAnyAuthenticated() // comunicado interno é pra todo mundo da operação ver
  async list(@CurrentUser() user: { role: string; tenantId?: string | null }) {
    const data = await this.svc.list(user.tenantId ?? null);
    return { success: true, data };
  }

  @Post()
  @Roles(...COMUNICADO_MGMT_ROLES)
  @ApiQuery({ name: 'rede', required: false, description: 'true para publicar como comunicado de rede (só Matriz)' })
  async create(@Body() dto: CreateComunicadoDto, @CurrentUser() user: { role: string; tenantId?: string | null; sub?: string }, @Query('rede') rede?: string) {
    // Só Matriz pode publicar comunicado de rede (tenantId nulo) — franquia
    // sempre publica no próprio tenant, mesmo se tentar forçar `rede=true`.
    const tenantId = rede === 'true' && ADMIN_ROLES.includes(user.role as any) ? null : (user.tenantId ?? null);
    const data = await this.svc.create(tenantId, dto, user);
    return { success: true, message: 'Comunicado publicado', data };
  }

  @Delete(':id')
  @Roles(...COMUNICADO_MGMT_ROLES)
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: { role: string; tenantId?: string | null; sub?: string }) {
    await this.svc.remove(id, user);
    return { success: true, message: 'Comunicado removido' };
  }
}
