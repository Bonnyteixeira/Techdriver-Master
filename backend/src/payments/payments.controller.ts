import { Controller, Get, Post, Body, Param, Query, UseGuards, ParseUUIDPipe, Ip } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PaymentsService, RequestingUser } from './payments.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentMethod } from './entities/payment.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { Role } from '../roles/roles.enum';
import { IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';

class RefundDto {
  @ApiProperty() @IsString() reason: string;
  // P7 (hardening): estorno é operação financeira crítica (doc/SECURITY.md §19) — exige MFA.
  @ApiPropertyOptional() @IsOptional() @IsString() mfaCode?: string;
}

@ApiTags('Payments')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('pagamentos')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Processar pagamento — POST /payments' })
  async create(@Body() dto: CreatePaymentDto, @CurrentUser() user: RequestingUser) {
    const data = await this.paymentsService.create(dto, user);
    return { success: true, message: 'Pagamento processado com sucesso', data };
  }

  @Get()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Listar pagamentos' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'method', required: false, enum: PaymentMethod })
  async findAll(
    @Query('tenantId') tenantId?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('method') method?: PaymentMethod,
  ) {
    const result = await this.paymentsService.findAll(tenantId, +page, +limit, method);
    return { success: true, ...result };
  }

  @Get('stats')
  @Roles(Role.MASTER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Estatísticas financeiras de pagamentos' })
  @ApiQuery({ name: 'tenantId', required: false })
  async getStats(@Query('tenantId') tenantId?: string) {
    const data = await this.paymentsService.getStats(tenantId);
    return { success: true, data };
  }

  @Get(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Consultar pagamento — GET /payments/:id' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.paymentsService.findOne(id);
    return { success: true, data };
  }

  @Post(':id/refund')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Estornar pagamento — POST /payments/:id/refund (API-003)' })
  async refund(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RefundDto, @CurrentUser('sub') userId: string, @Ip() ip?: string) {
    const data = await this.paymentsService.refund(id, dto.reason, userId, dto.mfaCode, ip);
    return { success: true, message: 'Pagamento estornado com sucesso', data };
  }

  @Post(':id/reprocess')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Reprocessar pagamento falho/pendente — POST /payments/:id/reprocess' })
  async reprocess(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.paymentsService.reprocess(id);
    return { success: true, message: 'Pagamento reprocessado com sucesso', data };
  }

  @Get(':id/gateway-status')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Status em tempo real no gateway — GET /payments/:id/gateway-status' })
  async gatewayStatus(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.paymentsService.getGatewayStatus(id);
    return { success: true, data };
  }
}
