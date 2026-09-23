import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, ParseUUIDPipe, Ip } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsPositive, IsOptional, IsString } from 'class-validator';
import { WithdrawalsService, RequestingUser } from './withdrawals.service';
import { CreateWithdrawalRequestDto } from './dto/create-withdrawal-request.dto';
import { RejectWithdrawalDto } from './dto/reject-withdrawal.dto';
import { WithdrawalStatus } from './entities/withdrawal-request.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

const OPERACIONAL_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];
const APROVACAO_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.TENANT_ADMIN];

class SolicitarSaqueMotoristaDto {
  @ApiProperty() @IsNumber() @IsPositive() amount: number;
  @ApiPropertyOptional({ description: 'Se omitido, usa a chave Pix já cadastrada na carteira' })
  @IsOptional() @IsString() pixKey?: string;
}

@ApiTags('Gestão Operacional — Saques')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('withdrawal-requests')
export class WithdrawalsController {
  constructor(private readonly svc: WithdrawalsService) {}

  @Post()
  @Roles(...APROVACAO_ROLES)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Solicitar saque em nome de um motorista' })
  async solicitar(@Body() dto: CreateWithdrawalRequestDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.solicitar(dto, user);
    return { success: true, message: 'Saque solicitado', data };
  }

  // Menu do Motorista — Carteira.
  @Post('minha')
  @Roles(Role.DRIVER)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Motorista logado solicita o próprio saque' })
  async solicitarComoMotorista(@Body() dto: SolicitarSaqueMotoristaDto, @CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.svc.solicitarComoMotorista(user.sub, dto.amount, dto.pixKey);
    return { success: true, message: 'Saque solicitado', data };
  }

  @Get('minhas')
  @Roles(Role.DRIVER)
  @ApiQuery({ name: 'status', required: false, enum: WithdrawalStatus })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiOperation({ summary: 'Solicitações de saque do motorista logado' })
  async listMinhas(
    @CurrentUser() user: RequestingUser & { sub: string },
    @Query('status') status?: WithdrawalStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.svc.listMinhas(user.sub, status, +page, +limit);
    return { success: true, ...result };
  }

  @Get()
  @Roles(...OPERACIONAL_ROLES)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: WithdrawalStatus })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiOperation({ summary: 'Listar solicitações de saque (multi-tenant, paginado)' })
  async list(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: WithdrawalStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.svc.list(user, tenantId, status, +page, +limit);
    return { success: true, ...result };
  }

  @Get('stats')
  @Roles(...OPERACIONAL_ROLES)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Totais de saques pendentes/pagos' })
  async stats(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.stats(user, tenantId);
    return { success: true, data };
  }

  @Patch(':id/em-analise')
  @Roles(...APROVACAO_ROLES)
  @ApiOperation({ summary: 'Colocar saque em análise' })
  async emAnalise(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.marcarEmAnalise(id, user);
    return { success: true, data };
  }

  @Patch(':id/aprovar')
  @Roles(...APROVACAO_ROLES)
  @ApiOperation({ summary: 'Aprovar saque' })
  async aprovar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.aprovar(id, user);
    return { success: true, message: 'Saque aprovado', data };
  }

  @Patch(':id/rejeitar')
  @Roles(...APROVACAO_ROLES)
  @ApiOperation({ summary: 'Rejeitar saque (devolve o valor bloqueado pro saldo disponível)' })
  async rejeitar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectWithdrawalDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.rejeitar(id, dto.motivo, user, dto.mfaCode);
    return { success: true, message: 'Saque rejeitado', data };
  }

  @Patch(':id/processar')
  @Roles(...APROVACAO_ROLES)
  @ApiOperation({ summary: 'Marcar saque como em processamento' })
  async processar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.processar(id, user);
    return { success: true, data };
  }

  @Patch(':id/pagar')
  @Roles(...APROVACAO_ROLES)
  @ApiOperation({ summary: 'Confirmar pagamento do saque (debita definitivamente da carteira) — exige MFA (doc/SECURITY.md §19)' })
  async pagar(@Param('id', ParseUUIDPipe) id: string, @Body('mfaCode') mfaCode: string | undefined, @CurrentUser() user: RequestingUser, @Ip() ip?: string) {
    const data = await this.svc.marcarPago(id, user, mfaCode, ip);
    return { success: true, message: 'Saque pago', data };
  }
}
