import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, ParseUUIDPipe, Ip, Headers } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsPositive, IsOptional, IsString, Matches, Max, MaxLength } from 'class-validator';
import { WithdrawalsService, RequestingUser } from './withdrawals.service';
import { SaqueAutomaticoService } from './saque-automatico.service';
import { CreateWithdrawalRequestDto } from './dto/create-withdrawal-request.dto';
import { RejectWithdrawalDto } from './dto/reject-withdrawal.dto';
import { WithdrawalRequest, WithdrawalStatus } from './entities/withdrawal-request.entity';
import { mascararChavePix } from '../common/utils/conta-recebimento.util';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

const OPERACIONAL_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];
const APROVACAO_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.TENANT_ADMIN];

class SolicitarSaqueMotoristaDto {
  @ApiProperty() @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive() @Max(1_000_000) amount: number;
  @ApiPropertyOptional({ description: 'Chave única por clique em "Sacar" (repetir a mesma chave devolve o mesmo saque). Alternativa ao header Idempotency-Key.' })
  @IsOptional() @IsString() @MaxLength(80) @Matches(/^[\w-]+$/) idempotencyKey?: string;
  // Compatibilidade com apps antigos: aceito mas IGNORADO — o saque automático
  // só envia para a conta de recebimento cadastrada (nunca para uma chave
  // digitada no momento do saque; ver achado FIN-11).
  @ApiPropertyOptional({ deprecated: true, description: 'Ignorado — o destino é sempre a conta de recebimento cadastrada' })
  @IsOptional() @IsString() pixKey?: string;
}

/**
 * Visão do saque para o próprio motorista: destino só MASCARADO (a chave/conta
 * completa vai apenas ao gateway) e sem campos internos de conciliação.
 */
function paraMotorista(w: WithdrawalRequest) {
  return {
    id: w.id, amount: Number(w.amount), status: w.status, automatico: w.automatico,
    destino: w.destinoMascarado ?? (w.pixKey ? mascararChavePix(null, w.pixKey) : null),
    motivoFalha: w.status === WithdrawalStatus.FALHOU || w.status === WithdrawalStatus.REJEITADO ? (w.motivoFalha ?? w.motivoRejeicao) : null,
    emConciliacao: w.status === WithdrawalStatus.PROCESSANDO && w.gatewayStatus === 'INDETERMINADO',
    comprovanteUrl: w.status === WithdrawalStatus.PAGO ? w.comprovanteUrl : null,
    createdAt: w.createdAt, pagoEm: w.pagoEm, falhouEm: w.falhouEm,
  };
}

@ApiTags('Gestão Operacional — Saques')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('gestao-operacional')
@Controller('withdrawal-requests')
export class WithdrawalsController {
  constructor(
    private readonly svc: WithdrawalsService,
    private readonly saqueAutomatico: SaqueAutomaticoService,
  ) {}

  @Post()
  @Roles(...APROVACAO_ROLES)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Solicitar saque em nome de um motorista' })
  async solicitar(@Body() dto: CreateWithdrawalRequestDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.solicitar(dto, user);
    return { success: true, message: 'Saque solicitado', data };
  }

  // Menu do Motorista — Carteira. Saque AUTOMÁTICO: valida conta/saldo/regras
  // e envia a transferência pelo gateway, sem aprovação humana.
  @Post('minha')
  @Roles(Role.DRIVER)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Motorista logado saca: transferência automática pelo gateway para a conta de recebimento cadastrada' })
  async solicitarComoMotorista(
    @Body() dto: SolicitarSaqueMotoristaDto,
    @CurrentUser() user: RequestingUser & { sub: string },
    @Headers('idempotency-key') idempotencyHeader?: string,
  ) {
    const data = await this.saqueAutomatico.solicitarComoMotorista(user.sub, dto.amount, idempotencyHeader || dto.idempotencyKey);
    const mensagem = data.status === WithdrawalStatus.PAGO ? 'Saque concluído'
      : data.status === WithdrawalStatus.FALHOU ? 'Saque não realizado — o valor voltou para o seu saldo'
      : 'Saque em processamento no gateway';
    return { success: true, message: mensagem, data: paraMotorista(data) };
  }

  @Get('minha/elegibilidade')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'O motorista pode sacar agora? (conta de recebimento, gateway, saldo, bloqueios e limites)' })
  async elegibilidade(@CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.saqueAutomatico.elegibilidadeComoMotorista(user.sub);
    return { success: true, data };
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
    return { success: true, ...result, data: result.data.map(paraMotorista) };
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
