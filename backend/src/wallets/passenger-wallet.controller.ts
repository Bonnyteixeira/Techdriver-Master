import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiProperty } from '@nestjs/swagger';
import { IsNumber, Min } from 'class-validator';
import { WalletsService } from './wallets.service';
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
  constructor(private readonly walletsService: WalletsService) {}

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
  @ApiOperation({ summary: 'Gera uma cobrança Pix real pra recarregar a carteira — crédito só acontece quando o webhook do gateway confirmar o pagamento' })
  async criarRecargaPix(@CurrentUser() user: { sub: string }, @Body() dto: CriarRecargaDto) {
    const data = await this.walletsService.criarRecargaPix(user.sub, dto.amount);
    return { success: true, data };
  }
}
