import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { Controller, Get, Post, Patch, Body, Query, UseGuards, Param, ParseUUIDPipe, Ip } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { WalletsService, RequestingUser } from './wallets.service';
import { UpdatePixKeyDto } from './dto/update-pix-key.dto';
import { AdjustBalanceDto } from './dto/adjust-balance.dto';
import { BlockBalanceDto } from './dto/block-balance.dto';
import { ReleaseBalanceDto } from './dto/release-balance.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { TransactionType } from './entities/wallet-transaction.entity';

// Somente perfis administrativos/financeiros têm acesso a carteiras — não há hoje
// nenhuma claim no JWT que ligue um usuário autenticado a um Motorista/Passageiro
// específico (app mobile motorista/passageiro ainda não existe), então não é possível
// validar "esta é a minha carteira" para Role.DRIVER com segurança. Ver doc/ROADMAP.md.
const WALLET_ADMIN_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN, Role.TENANT_ADMIN, Role.FRANCHISEE];

@ApiTags('Wallets')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('financeiro', 'gestao-operacional')
@Controller('wallets')
export class WalletsController {
  constructor(private readonly walletsService: WalletsService) {}

  // Menu do Motorista — Carteira. Rotas de UM segmento, precisam vir ANTES de
  // GET ':walletId/transactions' (mesmo motivo já documentado em
  // corridas.controller.ts) — 'me' nunca colidiria com um UUID de qualquer forma,
  // mas a ordem de declaração é a convenção já seguida no resto do controller.
  @Get('me')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Resumo da própria carteira (motorista logado) — GET /wallets/me' })
  async getMinhaCarteira(@CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.walletsService.getMinhaCarteira(user.sub);
    return { success: true, data };
  }

  @Get('me/transactions')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Extrato da própria carteira (motorista logado) — GET /wallets/me/transactions' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'periodo', required: false, enum: ['hoje', 'semana', 'mes'] })
  @ApiQuery({ name: 'dataInicial', required: false })
  @ApiQuery({ name: 'dataFinal', required: false })
  @ApiQuery({ name: 'type', required: false, enum: TransactionType })
  async getMinhasTransacoes(
    @CurrentUser() user: RequestingUser & { sub: string },
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('periodo') periodo?: 'hoje' | 'semana' | 'mes',
    @Query('dataInicial') dataInicial?: string,
    @Query('dataFinal') dataFinal?: string,
    @Query('type') type?: TransactionType,
  ) {
    const result = await this.walletsService.getMinhasTransacoes(user.sub, +page, +limit, { periodo, dataInicial, dataFinal, type });
    return { success: true, ...result };
  }

  @Patch('me/pix-key')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Cadastrar/atualizar a chave Pix da própria carteira (motorista logado) — PATCH /wallets/me/pix-key' })
  async atualizarMinhaPixKey(@CurrentUser() user: RequestingUser & { sub: string }, @Body() dto: UpdatePixKeyDto) {
    const data = await this.walletsService.atualizarPixKeyComoMotorista(user.sub, dto.pixKey);
    return { success: true, data };
  }

  @Get('balance')
  @Roles(...WALLET_ADMIN_ROLES)
  @ApiOperation({ summary: 'Saldo da carteira — GET /wallets/balance' })
  @ApiQuery({ name: 'ownerId', required: true })
  async getBalance(@Query('ownerId', new ParseUUIDPipe()) ownerId: string, @CurrentUser() requester: RequestingUser) {
    const data = await this.walletsService.getBalance(ownerId, requester);
    return { success: true, data };
  }

  @Get('transactions')
  @Roles(...WALLET_ADMIN_ROLES)
  @ApiOperation({ summary: 'Extrato financeiro em rede (multi-tenant) — GET /wallets/transactions' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getTransactionsByTenant(
    @CurrentUser() requester: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('type') type?: TransactionType,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.walletsService.listTransactionsByTenant(requester, tenantId, type, +page, +limit);
    return { success: true, ...result };
  }

  @Get('stats')
  @Roles(...WALLET_ADMIN_ROLES)
  @ApiOperation({ summary: 'Indicadores de fluxo de caixa (entradas/saídas por tipo) — GET /wallets/stats' })
  @ApiQuery({ name: 'tenantId', required: false })
  async getStats(@CurrentUser() requester: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.walletsService.getStats(requester, tenantId);
    return { success: true, data };
  }

  @Get(':walletId/transactions')
  @Roles(...WALLET_ADMIN_ROLES)
  @ApiOperation({ summary: 'Extrato da carteira — GET /wallets/transactions' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getTransactions(
    @Param('walletId', ParseUUIDPipe) walletId: string,
    @CurrentUser() requester: RequestingUser,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.walletsService.getTransactions(walletId, requester, +page, +limit);
    return { success: true, ...result };
  }

  // TD-M02 (Remediação Go-Live): a rota POST /wallets/withdraw foi REMOVIDA.
  // Era um caminho paralelo ao módulo `withdrawals` — debitava wallet.balance
  // na hora, com pixKey livre do corpo, SEM etapa de aprovação e SEM MFA,
  // quebrando a segregação de funções que o workflow de 6 status do
  // `withdrawals` existe para garantir. Todo saque passa obrigatoriamente por
  // POST /withdrawal-requests (bloqueia saldo → EM_ANALISE → APROVADO →
  // PROCESSANDO → PAGO, com MFA step-up em marcarPago). Nenhum consumidor de
  // frontend usava esta rota (grep confirmou).

  // ─── Gestão Operacional — submódulo Carteiras ──────────────────────────
  // Ajustes administrativos de saldo (ajustar/bloquear/liberar) movem dinheiro
  // de carteira real e só tinham o limite global de 300 req/min — mesmo
  // padrão/valor de saque do motorista e recarga Pix (10/min por usuário).

  @Post('ajustar-saldo')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.TENANT_ADMIN)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Ajuste manual de saldo (crédito ou débito administrativo, com motivo)' })
  async ajustarSaldo(@Body() dto: AdjustBalanceDto, @CurrentUser() requester: RequestingUser, @Ip() ip?: string) {
    const data = await this.walletsService.ajustarSaldo(dto, requester, ip);
    return { success: true, message: 'Saldo ajustado', data };
  }

  @Post('bloquear-saldo')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.TENANT_ADMIN)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Bloquear parte do saldo disponível (ex.: investigação, pendência documental)' })
  async bloquearSaldo(@Body() dto: BlockBalanceDto, @CurrentUser() requester: RequestingUser) {
    const data = await this.walletsService.bloquearSaldo(dto, requester);
    return { success: true, message: 'Saldo bloqueado', data };
  }

  @Post('liberar-saldo')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.TENANT_ADMIN)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Liberar saldo bloqueado de volta pro disponível' })
  async liberarSaldo(@Body() dto: ReleaseBalanceDto, @CurrentUser() requester: RequestingUser) {
    const data = await this.walletsService.liberarSaldo(dto, requester);
    return { success: true, message: 'Saldo liberado', data };
  }

  @Get('motorista/:driverId/resumo')
  @Roles(...WALLET_ADMIN_ROLES)
  @ApiOperation({ summary: 'Resumo da carteira do motorista (saldo + total recebido/sacado + último saque)' })
  async resumoMotorista(@Param('driverId', ParseUUIDPipe) driverId: string, @CurrentUser() requester: RequestingUser) {
    const data = await this.walletsService.resumoCarteiraMotorista(driverId, requester);
    return { success: true, data };
  }

  @Get('franquia/:tenantId/resumo')
  @Roles(...WALLET_ADMIN_ROLES)
  @ApiOperation({ summary: 'Resumo da carteira da franquia (saldo + receita + repasses + royalties)' })
  async resumoFranquia(@Param('tenantId', ParseUUIDPipe) tenantId: string, @CurrentUser() requester: RequestingUser) {
    const data = await this.walletsService.resumoFranquia(tenantId, requester);
    return { success: true, data };
  }

  @Get('matriz/resumo')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Resumo da carteira da Matriz (receita da plataforma + royalties + mensalidades da rede)' })
  async resumoMatriz(@CurrentUser() requester: RequestingUser) {
    const data = await this.walletsService.resumoMatriz(requester);
    return { success: true, data };
  }
}
