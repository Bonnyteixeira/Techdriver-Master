import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe, HttpCode, HttpStatus, Ip } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { TenantPaymentProvidersService } from './tenant-payment-providers.service';
import { CreateTenantPaymentProviderDto } from './dto/create-tenant-payment-provider.dto';
import { UpdateTenantPaymentProviderDto } from './dto/update-tenant-payment-provider.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

const GATEWAY_MGMT_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN];

// Sem @RequireModule aqui de propósito: usado dentro do Wizard de Cadastro de
// Franquia (backend/src/franchisees), etapa em que o tenant ainda pode nem
// ter `enabledModules` configurado — mesmo raciocínio de ModuleAccessGuard já
// tratar tenant sem enabledModules como liberado, só que aqui o endpoint é
// chamado por Matriz em nome de uma franquia que ainda está sendo criada.
@ApiTags('Payment Providers — Gateways por Tenant')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...GATEWAY_MGMT_ROLES)
@Controller('payment-providers/gateways')
export class TenantPaymentProvidersController {
  constructor(private readonly svc: TenantPaymentProvidersService) {}

  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | null {
    if (ADMIN_ROLES.includes(user.role as any)) return tenantIdParam || null;
    return user.tenantId ?? null;
  }

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  async list(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.list(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Post()
  @ApiQuery({ name: 'tenantId', required: false })
  async create(
    @Body() dto: CreateTenantPaymentProviderDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub?: string },
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.create(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Gateway cadastrado', data };
  }

  @Patch(':id')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTenantPaymentProviderDto, @CurrentUser('sub') userId?: string, @Ip() ip?: string) {
    const data = await this.svc.update(id, dto, userId, ip);
    return { success: true, message: 'Gateway atualizado', data };
  }

  @Post(':id/testar')
  async testar(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.svc.testar(id);
    return { success: true, data };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId?: string) {
    await this.svc.remove(id, userId);
    return { success: true, message: 'Gateway removido' };
  }
}
