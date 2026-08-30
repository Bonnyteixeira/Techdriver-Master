import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PassageirosService } from '../passageiros/passageiros.service';
import { CorridasService } from '../corridas/corridas.service';
import { PaymentsService } from '../payments/payments.service';
import { MotoristaSatus } from '../motoristas/entities/motorista.entity';

interface RequestingUser {
  role: Role;
  tenantId?: string | null;
}

@ApiTags('Admin Panel')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.SUPPORT_ADMIN, Role.AUDITOR_ADMIN, Role.TENANT_ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly motoService: MotoristasService,
    private readonly passService: PassageirosService,
    private readonly corrService: CorridasService,
    private readonly paymentsService: PaymentsService,
  ) {}

  // Não-master (aqui, só TENANT_ADMIN) é sempre restrito ao próprio tenant — ignora
  // tenantId vindo da query (bug real: antes disso, omitir o parâmetro dava visão de
  // toda a rede a um TENANT_ADMIN).
  private scopedTenantId(user: RequestingUser, tenantId?: string): string | undefined {
    // TD-M03: fail-CLOSED — TENANT_ADMIN sem tenant vinculado → 403.
    return resolveTenantScope(user, tenantId, { adminRoles: ADMIN_ROLES });
  }

  @Get('notifications')
  @ApiOperation({ summary: 'Resumo de notificações do painel — motoristas pendentes' })
  async notifications(@CurrentUser() user: RequestingUser) {
    // P7 (hardening): achado real — endpoint não tinha @CurrentUser() nenhum,
    // TENANT_ADMIN (incluído em @Roles desta classe) via GET /admin/notifications
    // via cada motorista PENDENTE de qualquer franquia, não só a própria.
    const pendingResult = await this.motoService.findAll(undefined, this.scopedTenantId(user, undefined), MotoristaSatus.PENDENTE, 1, 5);

    return {
      success: true,
      data: {
        pendingDrivers: {
          count: pendingResult.meta.total,
          items: pendingResult.data.map((d) => ({
            id: d.id,
            name: d.name,
            phone: d.phone,
            city: d.city,
            state: d.state,
            cnhCategory: d.cnhCategory,
            createdAt: d.createdAt,
          })),
        },
      },
    };
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Dashboard administrativo — GET /admin/dashboard' })
  @ApiQuery({ name: 'tenantId', required: false })
  async dashboard(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const scoped = this.scopedTenantId(user, tenantId);
    const [drivers, passengers, rides, financial] = await Promise.all([
      this.motoService.getStats(scoped),
      this.passService.getStats(user, tenantId),
      this.corrService.getStats(scoped),
      this.paymentsService.getStats(scoped),
    ]);
    return {
      success: true,
      data: { drivers, passengers, rides, financial },
    };
  }

  @Get('drivers')
  @ApiOperation({ summary: 'Motoristas — GET /admin/drivers' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async drivers(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: any,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.motoService.findAll(undefined, this.scopedTenantId(user, tenantId), status, +page, +limit);
    return { success: true, ...result };
  }

  @Get('passengers')
  @ApiOperation({ summary: 'Passageiros — GET /admin/passengers' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async passengers(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.passService.findAll(user, tenantId, undefined, +page, +limit);
    return { success: true, ...result };
  }

  @Get('rides')
  @ApiOperation({ summary: 'Corridas — GET /admin/rides' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async rides(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: any,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    // já escopado por this.scopedTenantId acima — passa undefined como requester pra
    // findAll não reaplicar escopo em cima de um valor que já é o final.
    const result = await this.corrService.findAll(undefined, this.scopedTenantId(user, tenantId), undefined, undefined, status, +page, +limit);
    return { success: true, ...result };
  }

  @Get('financial')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Resumo financeiro — GET /admin/financial' })
  @ApiQuery({ name: 'tenantId', required: false })
  async financial(@Query('tenantId') tenantId?: string) {
    const data = await this.paymentsService.getStats(tenantId);
    return { success: true, data };
  }

  @Get('reports')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Relatórios consolidados — GET /admin/reports' })
  @ApiQuery({ name: 'tenantId', required: false })
  async reports(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const [drivers, passengers, rides, financial] = await Promise.all([
      this.motoService.getStats(tenantId),
      this.passService.getStats(user, tenantId),
      this.corrService.getStats(tenantId),
      this.paymentsService.getStats(tenantId),
    ]);
    return {
      success: true,
      data: {
        generatedAt: new Date().toISOString(),
        tenantId: tenantId ?? 'global',
        drivers,
        passengers,
        rides,
        financial,
      },
    };
  }
}
