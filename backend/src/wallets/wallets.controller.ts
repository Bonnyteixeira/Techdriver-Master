import { Controller, Get, Post, Body, Query, UseGuards, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { WalletsService } from './wallets.service';
import { WithdrawDto } from './dto/withdraw.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

@ApiTags('Wallets')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('wallets')
export class WalletsController {
  constructor(private readonly walletsService: WalletsService) {}

  @Get('balance')
  @ApiOperation({ summary: 'Saldo da carteira — GET /wallets/balance' })
  @ApiQuery({ name: 'ownerId', required: true })
  async getBalance(@Query('ownerId') ownerId: string) {
    const data = await this.walletsService.getBalance(ownerId);
    return { success: true, data };
  }

  @Get(':walletId/transactions')
  @ApiOperation({ summary: 'Extrato da carteira — GET /wallets/transactions' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getTransactions(
    @Param('walletId', ParseUUIDPipe) walletId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.walletsService.getTransactions(walletId, +page, +limit);
    return { success: true, ...result };
  }

  @Post('withdraw')
  @Roles(Role.DRIVER, Role.MASTER_ADMIN, Role.FINANCIAL_ADMIN)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Solicitar saque — POST /wallets/withdraw (RN-024)' })
  async withdraw(@Body() dto: WithdrawDto, @CurrentUser('tenantId') tenantId: string) {
    const data = await this.walletsService.withdraw(dto, tenantId ?? 'global');
    return { success: true, message: 'Saque solicitado com sucesso', data };
  }
}
