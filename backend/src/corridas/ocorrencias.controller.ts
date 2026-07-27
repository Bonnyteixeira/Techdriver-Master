import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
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
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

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
    if (ADMIN_ROLES.includes(user.role as any)) return tenantIdParam || undefined;
    return user.tenantId ?? undefined;
  }

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  async list(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.list(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Post()
  async create(@Body() dto: CreateOcorrenciaDto) {
    const data = await this.svc.create(dto);
    return { success: true, message: 'Ocorrência registrada', data };
  }

  @Patch(':id/status')
  async updateStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStatusOcorrenciaDto) {
    const data = await this.svc.updateStatus(id, dto.status);
    return { success: true, message: 'Status atualizado', data };
  }
}
