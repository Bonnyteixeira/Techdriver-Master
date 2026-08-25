import { Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ReferralsService } from './referrals.service';
import { DriverReferralStatus } from './entities/driver-referral.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// Centro de Indicações — tela compartilhada entre motorista e passageiro
// (mobile/src/modules/shared/referrals). Sempre escopado ao usuário logado
// (BR-REF-011): nenhuma rota aqui aceita um id de motorista/passageiro vindo
// do cliente, só o `sub`/`role` do JWT decidem qual lado do funil (driver_
// referrals ou passenger_referrals) é consultado.
@ApiTags('Centro de Indicações')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.DRIVER, Role.PASSENGER)
@Controller('referrals')
export class ReferralsController {
  constructor(private readonly svc: ReferralsService) {}

  @Get('me')
  @ApiOperation({ summary: 'Resumo do Centro de Indicações do usuário logado (código, ganhos, status do programa)' })
  async resumo(@CurrentUser() user: { sub: string; role: Role }) {
    const data = user.role === Role.PASSENGER ? await this.svc.getResumoPassageiro(user.sub) : await this.svc.getResumo(user.sub);
    return { success: true, data };
  }

  @Get('me/historico')
  @ApiQuery({ name: 'status', required: false, enum: DriverReferralStatus })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiOperation({ summary: 'Lista paginada das indicações feitas pelo usuário logado' })
  async historico(
    @CurrentUser() user: { sub: string; role: Role },
    @Query('status') status?: DriverReferralStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const filtros = { status, page: page ? +page : undefined, limit: limit ? +limit : undefined };
    const result = user.role === Role.PASSENGER
      ? await this.svc.getHistoricoPassageiro(user.sub, filtros)
      : await this.svc.getHistorico(user.sub, filtros);
    return { success: true, ...result };
  }

  @Post('me/compartilhar')
  @ApiOperation({ summary: 'Registra o compartilhamento do código e retorna código/link/mensagem prontos para o Share nativo' })
  async compartilhar(@CurrentUser() user: { sub: string; role: Role }) {
    const data = user.role === Role.PASSENGER
      ? await this.svc.registrarCompartilhamentoPassageiro(user.sub)
      : await this.svc.registrarCompartilhamento(user.sub);
    return { success: true, data };
  }
}
