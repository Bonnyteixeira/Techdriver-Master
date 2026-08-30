import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { DriverDocumentTypesService } from './driver-document-types.service';
import { CreateDriverDocumentTypeDto } from './dto/create-driver-document-type.dto';
import { UpdateDriverDocumentTypeDto } from './dto/update-driver-document-type.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScopeOrNull } from '../common/utils/tenant-scope.util';

const MOTORISTA_MGMT_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];

@ApiTags('Motoristas — Tipos de Documento')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...MOTORISTA_MGMT_ROLES)
@RequireModule('motoristas')
@Controller('motoristas/tipos-documento')
export class DriverDocumentTypesController {
  constructor(private readonly svc: DriverDocumentTypesService) {}

  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | null {
    // RBAC Closure Audit (item 3 §10): helper único fail-CLOSED — papel de
    // franquia sem tenant vinculado agora recebe 403 em vez de "escopo de rede".
    return resolveTenantScopeOrNull(user, tenantIdParam);
  }

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  async list(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.list(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Post()
  async create(
    @Body() dto: CreateDriverDocumentTypeDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub?: string },
    @Query('tenantId') tenantId?: string,
  ) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.create(scope ?? user.tenantId ?? '', dto, user.sub);
    return { success: true, message: 'Tipo de documento criado', data };
  }

  @Patch(':id')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDriverDocumentTypeDto, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.update(id, dto, userId);
    return { success: true, message: 'Tipo de documento atualizado', data };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId?: string) {
    await this.svc.remove(id, userId);
    return { success: true, message: 'Tipo de documento removido' };
  }
}
