import { Body, Controller, Get, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsNumber, Min } from 'class-validator';
import { WalletsService } from './wallets.service';
import { CuponsService } from '../cupons/cupons.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../roles/roles.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';

class CriarRecargaDto {
  @ApiProperty()
  @IsNumber()
  @Min(5)
  amount: number;
}

class SetUsoAutomaticoDto {
  @ApiProperty()
  @IsBoolean()
  ativo: boolean;
}

// Carteira do passageiro — tela Solicitar Corrida (forma de pagamento
// "Carteira") e futura tela de gerenciamento. Recarga real só via Pix
// (ver WalletTopup) — sem @ModuleAccessGuard/RequireModule, mesmo espírito
// de PassengerCustomServicesController (rota de app do passageiro, não de
// liberação de módulo do Painel Master).
@ApiTags('Passageiros — Carteira')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.PASSENGER)
@Controller('passengers/me/wallet')
export class PassengerWalletController {
  constructor(
    private readonly walletsService: WalletsService,
    private readonly cuponsService: CuponsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Saldo da carteira do passageiro logado' })
  async getMinhaCarteira(@CurrentUser() user: { sub: string }) {
    const data = await this.walletsService.getMinhaCarteiraPassageiro(user.sub);
    return { success: true, data };
  }

  @Get('transactions')
  @ApiOperation({ summary: 'Extrato da carteira do passageiro logado' })
  async getMinhasTransacoes(@CurrentUser() user: { sub: string }, @Query('page') page?: string, @Query('limit') limit?: string) {
    const data = await this.walletsService.getMinhasTransacoesPassageiro(user.sub, page ? +page : 1, limit ? +limit : 20);
    return { success: true, data };
  }

  @Post('topup-pix')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Gera uma cobrança Pix real pra recarregar a carteira — crédito só acontece quando o webhook do gateway confirmar o pagamento' })
  async criarRecargaPix(@CurrentUser() user: { sub: string }, @Body() dto: CriarRecargaDto) {
    const data = await this.walletsService.criarRecargaPix(user.sub, dto.amount);
    return { success: true, data };
  }

  @Patch('auto-use')
  @ApiOperation({ summary: 'Liga/desliga "usar saldo da carteira automaticamente" — só a preferência, sem split de pagamento na corrida' })
  async setUsoAutomatico(@CurrentUser() user: { sub: string }, @Body() dto: SetUsoAutomaticoDto) {
    const data = await this.walletsService.setUsoAutomatico(user.sub, dto.ativo);
    return { success: true, data };
  }

  @Get('coupons')
  @ApiOperation({ summary: 'Cupons disponíveis pro passageiro logado (ativos, dentro da validade, do tenant dele ou de rede)' })
  async getCuponsDisponiveis(@CurrentUser('tenantId') tenantId: string) {
    const data = await this.cuponsService.listarDisponiveisParaPassageiro(tenantId);
    return { success: true, data };
  }
}
