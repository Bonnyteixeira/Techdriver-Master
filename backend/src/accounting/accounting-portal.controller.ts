import { BadRequestException, Controller, Get, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { AccountingPortalService } from './accounting-portal.service';
import { RegimeContabil } from '../controladoria/controladoria-aggregation.service';
import { RequestingUser } from './accounting.service';

function parsePeriodo(ano?: string, mes?: string): { ano: number; mes: number } {
  const a = Number(ano); const m = Number(mes);
  if (!Number.isInteger(a) || !Number.isInteger(m) || a < 2000 || a > 2100 || m < 1 || m > 12) {
    throw new BadRequestException('Informe ano (2000-2100) e mês (1-12).');
  }
  return { ano: a, mes: m };
}
const regimeOf = (r?: string): RegimeContabil => (r === 'caixa' ? 'caixa' : 'competencia');

// ─────────────────────────────────────────────────────────────────────────────
//  GATE 7.1 — Portal Contábil Multi-Franquia.
//
//  SÓ o papel CONTADOR (escritório de contabilidade externo). Todo endpoint
//  recebe `tenantId` (a franquia selecionada no seletor de contexto do portal)
//  e o valida contra a cadeia firma → relação ATIVA → grant do usuário →
//  permissão — nunca confia no id. Consome a Controladoria/Financeiro OFICIAIS
//  do tenant selecionado; não recalcula nada.
// ─────────────────────────────────────────────────────────────────────────────
@ApiTags('Contabilidade — Portal')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CONTADOR, Role.MASTER_ADMIN, Role.SUPER_ADMIN)
@Controller('accounting/portal')
export class AccountingPortalController {
  constructor(private readonly svc: AccountingPortalService) {}

  @Get('franquias')
  @ApiOperation({ summary: 'Minhas Franquias — as franquias que o escritório atende e este usuário pode acessar' })
  @ApiQuery({ name: 'page', required: false }) @ApiQuery({ name: 'limit', required: false }) @ApiQuery({ name: 'q', required: false })
  async minhasFranquias(@CurrentUser() user: RequestingUser, @Query('page') page?: string, @Query('limit') limit?: string, @Query('q') q?: string) {
    const r = await this.svc.minhasFranquias(user, { page: page ? +page : undefined, limit: limit ? +limit : undefined, q });
    return { success: true, ...r };
  }

  @Get('controladoria/dre')
  @ApiOperation({ summary: 'DRE oficial da franquia selecionada (Controladoria — não recalcula)' })
  @ApiQuery({ name: 'tenantId', required: true }) @ApiQuery({ name: 'ano', required: true }) @ApiQuery({ name: 'mes', required: true })
  @ApiQuery({ name: 'regime', required: false })
  async dre(@CurrentUser() user: RequestingUser, @Query('tenantId', ParseUUIDPipe) tenantId: string, @Query('ano') ano?: string, @Query('mes') mes?: string, @Query('regime') regime?: string) {
    const { ano: a, mes: m } = parsePeriodo(ano, mes);
    return { success: true, data: await this.svc.dre(user, tenantId, a, m, regimeOf(regime)) };
  }

  @Get('controladoria/fluxo-caixa')
  @ApiQuery({ name: 'tenantId', required: true }) @ApiQuery({ name: 'ano', required: true }) @ApiQuery({ name: 'mes', required: true })
  async fluxoCaixa(@CurrentUser() user: RequestingUser, @Query('tenantId', ParseUUIDPipe) tenantId: string, @Query('ano') ano?: string, @Query('mes') mes?: string) {
    const { ano: a, mes: m } = parsePeriodo(ano, mes);
    return { success: true, data: await this.svc.fluxoCaixa(user, tenantId, a, m) };
  }

  @Get('controladoria/indicadores')
  @ApiQuery({ name: 'tenantId', required: true }) @ApiQuery({ name: 'ano', required: true }) @ApiQuery({ name: 'mes', required: true })
  @ApiQuery({ name: 'regime', required: false })
  async indicadores(@CurrentUser() user: RequestingUser, @Query('tenantId', ParseUUIDPipe) tenantId: string, @Query('ano') ano?: string, @Query('mes') mes?: string, @Query('regime') regime?: string) {
    const { ano: a, mes: m } = parsePeriodo(ano, mes);
    return { success: true, data: await this.svc.indicadores(user, tenantId, a, m, regimeOf(regime)) };
  }

  @Get('controladoria/reconciliacao')
  @ApiOperation({ summary: 'Portal × Controladoria oficial — diferença esperada R$ 0,00' })
  @ApiQuery({ name: 'tenantId', required: true }) @ApiQuery({ name: 'ano', required: true }) @ApiQuery({ name: 'mes', required: true })
  async reconciliacao(@CurrentUser() user: RequestingUser, @Query('tenantId', ParseUUIDPipe) tenantId: string, @Query('ano') ano?: string, @Query('mes') mes?: string, @Query('regime') regime?: string) {
    const { ano: a, mes: m } = parsePeriodo(ano, mes);
    return { success: true, data: await this.svc.reconciliacao(user, tenantId, a, m, regimeOf(regime)) };
  }

  @Get('documentos')
  @ApiQuery({ name: 'tenantId', required: true }) @ApiQuery({ name: 'page', required: false }) @ApiQuery({ name: 'limit', required: false })
  async documentos(@CurrentUser() user: RequestingUser, @Query('tenantId', ParseUUIDPipe) tenantId: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    const r = await this.svc.listDocumentos(user, tenantId, { page: page ? +page : undefined, limit: limit ? +limit : undefined });
    return { success: true, ...r };
  }

  @Get('documentos/:id/download')
  @ApiQuery({ name: 'tenantId', required: true })
  async download(@CurrentUser() user: RequestingUser, @Param('id', ParseUUIDPipe) id: string, @Query('tenantId', ParseUUIDPipe) tenantId: string) {
    return { success: true, data: await this.svc.downloadDocumento(user, tenantId, id) };
  }
}
