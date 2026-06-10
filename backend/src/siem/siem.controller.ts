import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { SiemService } from './siem.service';
import { EmitEventDto } from './dto/emit-event.dto';
import { SiemAction, SiemSeverity } from './entities/siem-event.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

@ApiTags('SIEM — Segurança')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('siem')
export class SiemController {
  constructor(private readonly siemService: SiemService) {}

  // doc/10 §SIEM — consulta de eventos de segurança (RN-SEC-001)
  @Get('events')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Listar eventos de segurança — doc/10 §SIEM' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'action',   required: false, enum: SiemAction })
  @ApiQuery({ name: 'severity', required: false, enum: SiemSeverity })
  @ApiQuery({ name: 'page',     required: false })
  @ApiQuery({ name: 'limit',    required: false })
  async findAll(
    @Query('tenantId') tenantId?: string,
    @Query('action')   action?:   SiemAction,
    @Query('severity') severity?: SiemSeverity,
    @Query('page')     page  = 1,
    @Query('limit')    limit = 50,
  ) {
    const result = await this.siemService.findAll(tenantId, action, severity, +page, +limit);
    return { success: true, ...result };
  }

  // Dashboard de segurança — métricas para triagem
  @Get('stats')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Estatísticas de segurança — doc/10 §Monitoramento' })
  @ApiQuery({ name: 'tenantId', required: false })
  async getStats(@Query('tenantId') tenantId?: string) {
    const data = await this.siemService.getStats(tenantId);
    return { success: true, data };
  }

  // Exportação em CEF — formato nativo de Wazuh/Elastic/Splunk/Sentinel
  @Post('export/cef')
  @Roles(Role.MASTER_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Exportar evento em CEF (Common Event Format) — para Wazuh/Elastic/Splunk/Sentinel' })
  async exportCef(@Body() dto: EmitEventDto, @CurrentUser('tenantId') tenantId: string) {
    const event = await this.siemService.emit({ ...dto, tenantId: dto.tenantId ?? tenantId });
    const cef   = this.siemService.formatCefString(event);
    return { success: true, data: { cef, event } };
  }
}
