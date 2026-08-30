import { Controller, Get, Post, Patch, Body, Param, Query, Req, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import type { Request } from 'express';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { OcorrenciasService } from './ocorrencias.service';
import { CreateOcorrenciaDto } from './dto/create-ocorrencia.dto';
import { StatusOcorrencia } from './entities/ocorrencia.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';

const CORRIDA_MGMT_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.SUPPORT_ADMIN];

class UpdateStatusOcorrenciaDto {
  @ApiProperty({ enum: StatusOcorrencia }) @IsEnum(StatusOcorrencia) status: StatusOcorrencia;
}

@ApiTags('Corridas — Ocorrências')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...CORRIDA_MGMT_ROLES)
@RequireModule('corridas')
@Controller('corridas/ocorrencias')
export class OcorrenciasController {
  constructor(private readonly svc: OcorrenciasService) {}

  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | undefined {
    // RBAC Closure Audit (item 3 §10): helper único fail-CLOSED — papel de
    // franquia sem tenant vinculado agora recebe 403 em vez de "escopo de rede".
    return resolveTenantScope(user, tenantIdParam);
  }

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  async list(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.list(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Post()
  async create(
    @Body() dto: CreateOcorrenciaDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub: string },
    @Req() req: Request,
  ) {
    const data = await this.svc.create(dto, user as any, req.ip);
    return { success: true, message: 'Ocorrência registrada', data };
  }

  @Patch(':id/status')
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStatusOcorrenciaDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub: string },
    @Req() req: Request,
  ) {
    const data = await this.svc.updateStatus(id, dto.status, user as any, req.ip);
    return { success: true, message: 'Status atualizado', data };
  }
}
