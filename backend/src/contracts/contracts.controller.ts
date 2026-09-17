import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ContractsService } from './contracts.service';
import { CreateContractDto } from './dto/create-contract.dto';
import { UpdateContractDto } from './dto/update-contract.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { ContractStatus } from './entities/contract.entity';
import { resolveTenantScope, assertTenantAccess, assertValidTenantIdParam, ScopedRequester, ADMIN_ROLES } from '../common/utils/tenant-scope.util';

// GATE IA & INSIGHTS (§13) — governança jurídica (criar/editar/excluir/assinar/
// renovar) continua centralizada na Matriz, de propósito. Mas a LEITURA do
// próprio tenant precisa existir: sem isso, uma franquia com "juridico-contratos"
// habilitado no wizard tomava 403 ao abrir a própria tela de Contratos, e o
// IA & Insights mascarava esse 403 como "nenhuma pendência" (falso silencioso).
const CONTRACT_READ_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];

@ApiTags('Contracts')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('juridico-contratos')
@Controller('contracts')
export class ContractsController {
  constructor(private readonly svc: ContractsService) {}

  @Get()
  @Roles(...CONTRACT_READ_ROLES)
  @ApiOperation({ summary: 'Listar contratos — Matriz vê o tenant pedido (ou a rede); franquia só o próprio' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'contractType', required: false })
  @ApiQuery({ name: 'status', required: false, enum: ContractStatus })
  async findAll(
    @CurrentUser() user: ScopedRequester,
    @Query('tenantId') tenantId?: string,
    @Query('contractType') contractType?: string,
    @Query('status') status?: ContractStatus,
  ) {
    // GATE IA & INSIGHTS (segurança): tenantId malformado de um papel Matriz → 400, não 500.
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(tenantId);
    const scope = resolveTenantScope(user, tenantId);
    const data = await this.svc.findAll({ tenantId: scope, contractType, status });
    return { success: true, data };
  }

  @Get('expiring')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Contratos próximos do vencimento (30 dias)' })
  async expiring(@Query('days') days?: string, @Query('daysAhead') daysAhead?: string) {
    const d = days ?? daysAhead;
    const data = await this.svc.checkExpiring(d ? parseInt(d) : 30);
    return { success: true, data };
  }

  @Get(':id')
  @Roles(...CONTRACT_READ_ROLES)
  @ApiOperation({ summary: 'Buscar contrato por ID — franquia só o próprio (IDOR)' })
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: ScopedRequester) {
    const data = await this.svc.findOne(id);
    assertTenantAccess(data.tenantId, user);
    return { success: true, data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Criar contrato' })
  async create(@Body() dto: CreateContractDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.create(dto, userId);
    return { success: true, message: 'Contrato criado com sucesso', data };
  }

  @Patch(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Atualizar contrato' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateContractDto, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.update(id, dto, userId);
    return { success: true, message: 'Contrato atualizado', data };
  }

  @Patch(':id/sign')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Registrar assinatura do contrato' })
  async sign(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.sign(id, userId);
    return { success: true, message: 'Contrato assinado', data };
  }

  @Post(':id/renew')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Renovar contrato (gera nova versão)' })
  async renew(@Param('id', ParseUUIDPipe) id: string, @Body('expiresAt') expiresAt: string, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.renew(id, new Date(expiresAt), userId);
    return { success: true, message: 'Contrato renovado', data };
  }

  @Patch(':id/status')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Atualizar status do contrato' })
  async updateStatus(@Param('id', ParseUUIDPipe) id: string, @Body('status') status: ContractStatus, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.updateStatus(id, status, userId);
    return { success: true, data };
  }

  @Delete(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Excluir contrato' })
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId?: string) {
    await this.svc.remove(id, userId);
    return { success: true, message: 'Contrato removido' };
  }
}
