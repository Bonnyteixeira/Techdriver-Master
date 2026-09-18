import { BadRequestException, Body, Controller, Get, Param, Post, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { AccountingPortalService } from './accounting-portal.service';
import { AccountingB2BService } from './accounting-b2b.service';
import {
  AceitarConviteDto, ComentarSolicitacaoDto,
  CriarExportacaoDto, CriarSolicitacaoDto, GerarPacoteDto,
} from './dto/accounting-b2b.dto';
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
@ApiTags('Portal Contábil')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CONTADOR, Role.MASTER_ADMIN, Role.SUPER_ADMIN)
@Controller('accounting/portal')
export class AccountingPortalController {
  constructor(
    private readonly svc: AccountingPortalService,
    private readonly b2b: AccountingB2BService,
  ) {}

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

  /* ───────────────────────────── CTB-P2 · CONVITES ──────────────────────── */

  @Get('convites/:token')
  @ApiOperation({ summary: 'Preview do convite recebido (o CONTADOR confere antes de aceitar)' })
  async previewConvite(@Param('token') token: string) {
    return { success: true, data: await this.b2b.convitePorToken(token) };
  }

  @Post('convites/aceitar')
  @ApiOperation({ summary: 'Aceitar convite — cria a relação escritório↔franquia e o grant deste login' })
  async aceitarConvite(@CurrentUser() user: RequestingUser, @Body() dto: AceitarConviteDto) {
    return { success: true, data: await this.b2b.aceitarConvite(user, dto.token, dto) };
  }

  /* ───────────────────────────── CTB-P1 · PERÍODOS ──────────────────────── */

  @Get('periodos')
  @ApiQuery({ name: 'tenantId', required: true })
  async periodos(@CurrentUser() user: RequestingUser, @Query('tenantId', ParseUUIDPipe) tenantId: string) {
    return { success: true, ...(await this.b2b.periodos(user, tenantId)) };
  }

  /* ────────────────────────── CTB-P3 · SOLICITAÇÕES ─────────────────────── */

  @Get('solicitacoes')
  @ApiQuery({ name: 'tenantId', required: true }) @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false }) @ApiQuery({ name: 'limit', required: false })
  async listSolicitacoes(@CurrentUser() user: RequestingUser, @Query('tenantId', ParseUUIDPipe) tenantId: string,
    @Query('status') status?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return { success: true, ...(await this.b2b.minhasSolicitacoes(user, tenantId, { status, page: page ? +page : undefined, limit: limit ? +limit : undefined })) };
  }

  @Get('solicitacoes/:id')
  @ApiQuery({ name: 'tenantId', required: true })
  async getSolicitacao(@CurrentUser() user: RequestingUser, @Param('id', ParseUUIDPipe) id: string, @Query('tenantId', ParseUUIDPipe) tenantId: string) {
    return { success: true, data: await this.b2b.obterSolicitacao(user, tenantId, id) };
  }

  @Post('solicitacoes')
  @ApiQuery({ name: 'tenantId', required: true })
  async criarSolicitacao(@CurrentUser() user: RequestingUser, @Query('tenantId', ParseUUIDPipe) tenantId: string, @Body() dto: CriarSolicitacaoDto) {
    return { success: true, data: await this.b2b.criarSolicitacao(user, tenantId, dto) };
  }

  @Post('solicitacoes/:id/comentar')
  @ApiQuery({ name: 'tenantId', required: true })
  async comentarSolicitacao(@CurrentUser() user: RequestingUser, @Param('id', ParseUUIDPipe) id: string,
    @Query('tenantId', ParseUUIDPipe) tenantId: string, @Body() dto: ComentarSolicitacaoDto) {
    return { success: true, data: await this.b2b.comentarSolicitacao(user, tenantId, id, dto) };
  }

  @Post('solicitacoes/:id/cancelar')
  @ApiQuery({ name: 'tenantId', required: true })
  async cancelarSolicitacao(@CurrentUser() user: RequestingUser, @Param('id', ParseUUIDPipe) id: string, @Query('tenantId', ParseUUIDPipe) tenantId: string) {
    return { success: true, data: await this.b2b.cancelarSolicitacao(user, tenantId, id) };
  }

  /* ────────────────────── CTB-P3 · PACOTES CONTÁBEIS ────────────────────── */

  @Get('pacotes')
  @ApiQuery({ name: 'tenantId', required: true }) @ApiQuery({ name: 'periodo', required: false })
  async listPacotes(@CurrentUser() user: RequestingUser, @Query('tenantId', ParseUUIDPipe) tenantId: string, @Query('periodo') periodo?: string) {
    return { success: true, ...(await this.b2b.listarPacotes(user, tenantId, periodo)) };
  }

  @Get('pacotes/:id')
  @ApiQuery({ name: 'tenantId', required: true })
  async getPacote(@CurrentUser() user: RequestingUser, @Param('id', ParseUUIDPipe) id: string, @Query('tenantId', ParseUUIDPipe) tenantId: string) {
    return { success: true, data: await this.b2b.obterPacote(user, tenantId, id) };
  }

  @Post('pacotes')
  @ApiQuery({ name: 'tenantId', required: true })
  async gerarPacote(@CurrentUser() user: RequestingUser, @Query('tenantId', ParseUUIDPipe) tenantId: string, @Body() dto: GerarPacoteDto) {
    return { success: true, data: await this.b2b.gerarPacote(user, tenantId, dto.ano, dto.mes, regimeOf(dto.regime)) };
  }

  /* ─────────────────────────── CTB-P4 · EXPORTAÇÕES ─────────────────────── */

  @Get('exportacoes')
  @ApiQuery({ name: 'tenantId', required: true })
  async listExportacoes(@CurrentUser() user: RequestingUser, @Query('tenantId', ParseUUIDPipe) tenantId: string) {
    return { success: true, ...(await this.b2b.listarExportacoes(user, tenantId)) };
  }

  @Post('exportacoes')
  @ApiQuery({ name: 'tenantId', required: true })
  async criarExportacao(@CurrentUser() user: RequestingUser, @Query('tenantId', ParseUUIDPipe) tenantId: string, @Body() dto: CriarExportacaoDto) {
    return { success: true, data: await this.b2b.criarExportacao(user, tenantId, dto) };
  }

  @Get('exportacoes/:id/download')
  @ApiQuery({ name: 'tenantId', required: true })
  async downloadExportacao(@CurrentUser() user: RequestingUser, @Param('id', ParseUUIDPipe) id: string, @Query('tenantId', ParseUUIDPipe) tenantId: string) {
    return { success: true, data: await this.b2b.baixarExportacao(user, tenantId, id) };
  }

  /* ─────────────────────────────── AUDITORIA ────────────────────────────── */

  @Get('auditoria')
  @ApiQuery({ name: 'tenantId', required: true }) @ApiQuery({ name: 'page', required: false }) @ApiQuery({ name: 'limit', required: false })
  async auditoria(@CurrentUser() user: RequestingUser, @Query('tenantId', ParseUUIDPipe) tenantId: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return { success: true, ...(await this.b2b.auditoriaPortal(user, tenantId, { page: page ? +page : undefined, limit: limit ? +limit : undefined })) };
  }
}
