import { Controller, Get, Post, Body, Query, UseGuards, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { WalletsService, RequestingUser } from './wallets.service';
import { WithdrawDto } from './dto/withdraw.dto';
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
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('wallets')
export class WalletsController {
  constructor(private readonly walletsService: WalletsService) {}

  @Get('balance')
  @Roles(...WALLET_ADMIN_ROLES)
  @ApiOperation({ summary: 'Saldo da carteira — GET /wallets/balance' })
  @ApiQuery({ name: 'ownerId', required: true })
  async getBalance(@Query('ownerId') ownerId: string, @CurrentUser() requester: RequestingUser) {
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

  @Post('withdraw')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.TENANT_ADMIN)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Solicitar saque — POST /wallets/withdraw (RN-024)' })
  async withdraw(@Body() dto: WithdrawDto, @CurrentUser() requester: RequestingUser) {
    const data = await this.walletsService.withdraw(dto, requester);
    return { success: true, message: 'Saque solicitado com sucesso', data };
  }
}
