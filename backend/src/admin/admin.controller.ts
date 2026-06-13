import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../roles/roles.enum';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PassageirosService } from '../passageiros/passageiros.service';
import { CorridasService } from '../corridas/corridas.service';
import { PaymentsService } from '../payments/payments.service';
import { LeadsService } from '../leads/leads.service';
import { MotoristaSatus } from '../motoristas/entities/motorista.entity';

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
    private readonly leadsService: LeadsService,
  ) {}

  @Get('notifications')
  @ApiOperation({ summary: 'Resumo de notificações do painel — motoristas pendentes + leads recentes' })
  async notifications() {
    const [pendingResult, recentLeads, totalLeads] = await Promise.all([
      this.motoService.findAll(undefined, MotoristaSatus.PENDENTE, 1, 5),
      this.leadsService.findRecent(5),
      this.leadsService.countAll(),
    ]);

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
        recentLeads: {
          count: totalLeads,
          items: recentLeads.map((l) => ({
            id: l.id,
            type: l.type,
            name: l.name,
            email: l.email,
            phone: l.phone,
            city: l.city,
            state: l.state,
            interest: l.interest,
            createdAt: l.createdAt,
          })),
        },
      },
    };
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Dashboard administrativo — GET /admin/dashboard' })
  @ApiQuery({ name: 'tenantId', required: false })
  async dashboard(@Query('tenantId') tenantId?: string) {
    const [drivers, passengers, rides, financial] = await Promise.all([
      this.motoService.getStats(tenantId),
      this.passService.getStats(tenantId),
      this.corrService.getStats(tenantId),
      this.paymentsService.getStats(tenantId),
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
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: any,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.motoService.findAll(tenantId, status, +page, +limit);
    return { success: true, ...result };
  }

  @Get('passengers')
  @ApiOperation({ summary: 'Passageiros — GET /admin/passengers' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async passengers(
    @Query('tenantId') tenantId?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.passService.findAll(tenantId, undefined, +page, +limit);
    return { success: true, ...result };
  }

  @Get('rides')
  @ApiOperation({ summary: 'Corridas — GET /admin/rides' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async rides(
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: any,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.corrService.findAll(tenantId, undefined, undefined, status, +page, +limit);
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
  async reports(@Query('tenantId') tenantId?: string) {
    const [drivers, passengers, rides, financial] = await Promise.all([
      this.motoService.getStats(tenantId),
      this.passService.getStats(tenantId),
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
