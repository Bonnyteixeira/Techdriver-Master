import { Controller, ForbiddenException, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AuditLogsService } from './audit-logs.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScope, ScopedRequester } from '../common/utils/tenant-scope.util';

// GATE SECURITY 1.0 (achado real): módulos como Segurança & Risco, RH e
// Recursos Humanos liberam sua própria aba "Auditoria" para TENANT_ADMIN /
// MANAGER / SUPPORT_ADMIN (mesmos papéis do controller do módulo), mas este
// controller só aceitava MASTER_ADMIN/SUPER_ADMIN/AUDITOR_ADMIN — a aba
// devolvia 403 (engolido pelo front como "0 registros"), nunca os dados
// reais. Ampliado para os papéis de tenant, com escopo obrigatoriamente
// travado no próprio tenant via resolveTenantScope (fail-closed).
@ApiTags('Audit Logs')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.AUDITOR_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  // RBAC Closure Audit (item 2 §10) removeu SUPPORT_ADMIN de RH/Contabilidade
  // por exporem dado pessoal/financeiro sensível de toda a rede — preservado
  // aqui: SUPPORT_ADMIN agora pode ler auditoria (ex: Segurança & Risco), mas
  // continua barrado destes `resource` específicos, mesmo dentro do próprio
  // tenant.
  private static readonly RESOURCES_BLOCKED_FOR_SUPPORT = ['hr', 'contabilidade', 'contabilidade_portal'];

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
    @CurrentUser() user: ScopedRequester,
    @Query('tenantId') tenantId?: string,
    @Query('resource') resource?: string,
    @Query('userId') userId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ) {
    if (resource && user.role === Role.SUPPORT_ADMIN && AuditLogsController.RESOURCES_BLOCKED_FOR_SUPPORT.includes(resource)) {
      throw new ForbiddenException('Acesso negado à auditoria deste módulo');
    }
    const scopedTenantId = resolveTenantScope(user, tenantId);
    const result = await this.auditLogsService.findAll({
      tenantId: scopedTenantId,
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
  // Integridade é uma checagem GLOBAL (toda a tabela audit_logs, todos os
  // tenants) — nunca liberada para papéis de tenant, só Matriz/Auditoria.
  @Get('verify-chain')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Verifica a integridade da cadeia de hash SHA-256 da trilha de auditoria (F-05)' })
  async verifyChain() {
    const result = await this.auditLogsService.verifyChain();
    return { success: true, ...result };
  }
}
