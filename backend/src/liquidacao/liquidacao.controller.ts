import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { Controller, Get, Query, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { LiquidacaoService, PeriodoLiquidacao } from './liquidacao.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestingUser } from '../billing-plans/billing-plans.service';
import { Role } from '../roles/roles.enum';

const GESTAO_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN, Role.FRANCHISEE];
const PERIODOS_VALIDOS: PeriodoLiquidacao[] = ['diario', 'semanal', 'mensal'];

@ApiTags('Gestão Operacional — Liquidação')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('gestao-operacional')
@Roles(...GESTAO_ROLES)
@Controller('liquidacao')
export class LiquidacaoController {
  constructor(private readonly svc: LiquidacaoService) {}

  @Get('relatorio')
  @ApiQuery({ name: 'periodo', enum: PERIODOS_VALIDOS })
  @ApiQuery({ name: 'data', required: false, description: 'Qualquer data dentro do período desejado — padrão hoje' })
  @ApiQuery({ name: 'tenantId', required: false })
  async relatorio(
    @CurrentUser() user: RequestingUser,
    @Query('periodo') periodo: PeriodoLiquidacao,
    @Query('data') data?: string,
    @Query('tenantId') tenantId?: string,
  ) {
    if (!PERIODOS_VALIDOS.includes(periodo)) throw new BadRequestException('periodo deve ser diario, semanal ou mensal');
    const relatorio = await this.svc.gerarRelatorio(user, periodo, data, tenantId);
    return { success: true, data: relatorio };
  }
}
