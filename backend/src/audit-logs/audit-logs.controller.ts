import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AuditLogsService } from './audit-logs.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../roles/roles.enum';

@ApiTags('Audit Logs')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.AUDITOR_ADMIN)
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar logs de auditoria (opcionalmente filtrados por tenant/módulo/período)' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'resource', required: false, description: 'Filtra pelo módulo, ex: contracts, support, settings, marketing' })
  @ApiQuery({ name: 'userId', required: false })
  @ApiQuery({ name: 'from', required: false, description: 'ISO date' })
  @ApiQuery({ name: 'to', required: false, description: 'ISO date' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @Query('tenantId') tenantId?: string,
    @Query('resource') resource?: string,
    @Query('userId') userId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ) {
    const result = await this.auditLogsService.findAll({
      tenantId,
      resource,
      userId,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
      page: +page,
      limit: +limit,
    });
    return { success: true, ...result };
  }

  // GATE 6 (F-05) — revalida a cadeia de hash da trilha de auditoria.
  // `ok:false` = alguém adulterou/removeu uma linha (só possível burlando os
  // triggers com acesso privilegiado ao banco) — dispara investigação.
  @Get('verify-chain')
  @ApiOperation({ summary: 'Verifica a integridade da cadeia de hash SHA-256 da trilha de auditoria (F-05)' })
  async verifyChain() {
    const result = await this.auditLogsService.verifyChain();
    return { success: true, ...result };
  }
}
