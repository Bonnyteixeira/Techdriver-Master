import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { CorporateService, RequestingUser } from './corporate.service';
import { CompanyDto, ContractDto, CostCenterDto, EmployeeDto, UsageRuleDto, RideRequestDto, RideDto, InvoiceDto } from './dto/corporate.dto';
import { CorporateRequestStatus } from './entities/corporate-ride-request.entity';
import { CorporateRideStatus } from './entities/corporate-ride.entity';
import { CorporateInvoiceStatus } from './entities/corporate-invoice.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// Gestão corporativa (empresas/contratos/faturamento) é tenant-management — nunca
// exposta a DRIVER/PASSENGER.
const CORPORATE_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];

@ApiTags('Corporativo / Multi-Empresa')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...CORPORATE_ROLES)
@RequireModule('corporativo')
@Controller('corporate')
export class CorporateController {
  constructor(private readonly svc: CorporateService) {}

  // ─── Empresas ───────────────────────────────────────────────────────────
  @Get('companies') @ApiQuery({ name: 'tenantId', required: false })
  async listCompanies(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) { return { success: true, data: await this.svc.listCompanies(user, tenantId) }; }

  @Post(':tenantId/companies')
  async createCompany(@Param('tenantId') tenantId: string, @Body() dto: CompanyDto, @CurrentUser() user: RequestingUser) {
    return { success: true, message: 'Empresa criada com sucesso', data: await this.svc.createCompany(tenantId, dto, user) };
  }

  @Patch('companies/:id')
  async updateCompany(@Param('id') id: string, @Body() dto: Partial<CompanyDto>, @CurrentUser() user: RequestingUser) {
    return { success: true, message: 'Empresa atualizada', data: await this.svc.updateCompany(id, dto, user) };
  }

  @Delete('companies/:id')
  async removeCompany(@Param('id') id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeCompany(id, user);
    return { success: true, message: 'Empresa removida' };
  }

  // ─── Contratos ──────────────────────────────────────────────────────────
  @Get('contracts') @ApiQuery({ name: 'tenantId', required: false })
  async listContracts(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) { return { success: true, data: await this.svc.listContracts(user, tenantId) }; }

  @Post(':tenantId/contracts')
  async createContract(@Param('tenantId') tenantId: string, @Body() dto: ContractDto, @CurrentUser() user: RequestingUser) {
    return { success: true, message: 'Contrato criado com sucesso', data: await this.svc.createContract(tenantId, dto, user) };
  }

  @Patch('contracts/:id')
  async updateContract(@Param('id') id: string, @Body() dto: Partial<ContractDto>, @CurrentUser() user: RequestingUser) {
    return { success: true, message: 'Contrato atualizado', data: await this.svc.updateContract(id, dto, user) };
  }

  @Delete('contracts/:id')
  async removeContract(@Param('id') id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeContract(id, user);
    return { success: true, message: 'Contrato removido' };
  }

  // ─── Centros de Custo ───────────────────────────────────────────────────
  @Get('cost-centers') @ApiQuery({ name: 'tenantId', required: false })
  async listCostCenters(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) { return { success: true, data: await this.svc.listCostCenters(user, tenantId) }; }

  @Post(':tenantId/cost-centers')
  async createCostCenter(@Param('tenantId') tenantId: string, @Body() dto: CostCenterDto, @CurrentUser() user: RequestingUser) {
    return { success: true, message: 'Centro de custo criado com sucesso', data: await this.svc.createCostCenter(tenantId, dto, user) };
  }

  @Patch('cost-centers/:id')
  async updateCostCenter(@Param('id') id: string, @Body() dto: Partial<CostCenterDto>, @CurrentUser() user: RequestingUser) {
    return { success: true, message: 'Centro de custo atualizado', data: await this.svc.updateCostCenter(id, dto, user) };
  }

  @Delete('cost-centers/:id')
  async removeCostCenter(@Param('id') id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeCostCenter(id, user);
    return { success: true, message: 'Centro de custo removido' };
  }

  // ─── Funcionários ───────────────────────────────────────────────────────
  @Get('employees') @ApiQuery({ name: 'tenantId', required: false })
  async listEmployees(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) { return { success: true, data: await this.svc.listEmployees(user, tenantId) }; }

  @Post(':tenantId/employees')
  async createEmployee(@Param('tenantId') tenantId: string, @Body() dto: EmployeeDto, @CurrentUser() user: RequestingUser) {
    return { success: true, message: 'Funcionário criado com sucesso', data: await this.svc.createEmployee(tenantId, dto, user) };
  }

  @Patch('employees/:id')
  async updateEmployee(@Param('id') id: string, @Body() dto: Partial<EmployeeDto>, @CurrentUser() user: RequestingUser) {
    return { success: true, message: 'Funcionário atualizado', data: await this.svc.updateEmployee(id, dto, user) };
  }

  @Delete('employees/:id')
  async removeEmployee(@Param('id') id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeEmployee(id, user);
    return { success: true, message: 'Funcionário removido' };
  }

  // ─── Regras de Utilização ───────────────────────────────────────────────
  @Get('usage-rules/:empresaId') @ApiQuery({ name: 'tenantId', required: true })
  async getUsageRule(@Param('empresaId') empresaId: string, @Query('tenantId') tenantId: string, @CurrentUser() user: RequestingUser) {
    return { success: true, data: await this.svc.getUsageRule(empresaId, tenantId, user) };
  }

  @Patch('usage-rules/:empresaId')
  async updateUsageRule(@Param('empresaId') empresaId: string, @Body() dto: UsageRuleDto & { tenantId: string }, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateUsageRule(empresaId, dto.tenantId, dto.permissoes as any, dto.restricoes as any, user);
    return { success: true, message: 'Regras de utilização atualizadas', data };
  }

  // ─── Solicitações ───────────────────────────────────────────────────────
  @Get('ride-requests') @ApiQuery({ name: 'tenantId', required: false })
  async listRequests(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) { return { success: true, data: await this.svc.listRequests(user, tenantId) }; }

  @Post(':tenantId/ride-requests')
  async createRequest(@Param('tenantId') tenantId: string, @Body() dto: RideRequestDto, @CurrentUser() user: RequestingUser) {
    return { success: true, message: 'Solicitação criada com sucesso', data: await this.svc.createRequest(tenantId, dto as any, user) };
  }

  @Patch('ride-requests/:id/status')
  async updateRequestStatus(@Param('id') id: string, @Body('status') status: CorporateRequestStatus, @CurrentUser() user: RequestingUser) {
    return { success: true, message: 'Status atualizado', data: await this.svc.updateRequestStatus(id, status, user) };
  }

  // ─── Corridas Corporativas ──────────────────────────────────────────────
  @Get('rides') @ApiQuery({ name: 'tenantId', required: false })
  async listRides(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) { return { success: true, data: await this.svc.listRides(user, tenantId) }; }

  @Post(':tenantId/rides')
  async createRide(@Param('tenantId') tenantId: string, @Body() dto: RideDto, @CurrentUser() user: RequestingUser) {
    return { success: true, message: 'Corrida corporativa registrada com sucesso', data: await this.svc.createRide(tenantId, dto as any, user) };
  }

  @Patch('rides/:id/status')
  async updateRideStatus(@Param('id') id: string, @Body('status') status: CorporateRideStatus, @CurrentUser() user: RequestingUser) {
    return { success: true, message: 'Status atualizado', data: await this.svc.updateRideStatus(id, status, user) };
  }

  // ─── Faturamento ────────────────────────────────────────────────────────
  @Get('invoices') @ApiQuery({ name: 'tenantId', required: false })
  async listInvoices(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) { return { success: true, data: await this.svc.listInvoices(user, tenantId) }; }

  @Post(':tenantId/invoices')
  async createInvoice(@Param('tenantId') tenantId: string, @Body() dto: InvoiceDto, @CurrentUser() user: RequestingUser) {
    return { success: true, message: 'Fatura criada com sucesso', data: await this.svc.createInvoice(tenantId, dto as any, user) };
  }

  @Patch('invoices/:id/status')
  async updateInvoiceStatus(@Param('id') id: string, @Body('status') status: CorporateInvoiceStatus, @CurrentUser() user: RequestingUser) {
    return { success: true, message: 'Status atualizado', data: await this.svc.updateInvoiceStatus(id, status, user) };
  }
}
