import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { assertValidTenantIdParam, MASTER_ROLES, resolveTenantScope } from '../common/utils/tenant-scope.util';
import { executarComoTenant } from '../common/rls/rls-context';
import { ProgressaoService, RequisitanteProgressao } from './progressao.service';
import { AlterarRecebimentoDto, DecisaoManualDto, SalvarPoliticaDto, SalvarRequisitoCategoriaDto } from './dto/progressao.dto';

// Leitura: Matriz (inclusive papéis funcionais) + franquia. Escrita: Matriz
// (MASTER/SUPER) + administração da franquia — a Matriz sempre pode o que a
// franquia pode. O padrão da rede (`politica-padrao`) é só da Matriz.
const LEITURA = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.SUPPORT_ADMIN, Role.AUDITOR_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE] as const;
const ESCRITA = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER] as const;
const LEITURA_ROLES_MATRIZ = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.SUPPORT_ADMIN, Role.AUDITOR_ADMIN];

@ApiTags('Progressão de motoristas')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('progressao')
export class ProgressaoController {
  constructor(private readonly progressao: ProgressaoService) {}

  private tenantObrigatorio(user: RequisitanteProgressao, tenantId?: string, leitura = false): string {
    assertValidTenantIdParam(tenantId);
    const t = resolveTenantScope(user as any, tenantId, { adminRoles: leitura ? LEITURA_ROLES_MATRIZ : MASTER_ROLES });
    if (!t) throw new BadRequestException('Escolha a franquia (tenantId) para esta operação.');
    return t;
  }

  // ─── Padrão da Matriz ────────────────────────────────────────────────
  @Get('politica-padrao')
  @Roles(...LEITURA)
  getPadrao() {
    return this.progressao.getPolitica(null);
  }

  @Put('politica-padrao')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  salvarPadrao(@Body() dto: SalvarPoliticaDto, @CurrentUser() user: RequisitanteProgressao) {
    return this.progressao.salvarPolitica(null, dto as any, user);
  }

  // ─── Política da franquia ────────────────────────────────────────────
  @Get('politica')
  @Roles(...LEITURA)
  getPolitica(@CurrentUser() user: RequisitanteProgressao, @Query('tenantId') tenantId?: string) {
    return this.progressao.getPolitica(this.tenantObrigatorio(user, tenantId, true));
  }

  @Put('politica')
  @Roles(...ESCRITA)
  salvarPolitica(@Body() dto: SalvarPoliticaDto, @CurrentUser() user: RequisitanteProgressao, @Query('tenantId') tenantId?: string) {
    return this.progressao.salvarPolitica(this.tenantObrigatorio(user, tenantId), dto as any, user);
  }

  // ─── Requisitos por categoria ────────────────────────────────────────
  @Get('categorias')
  @Roles(...LEITURA)
  listarCategorias(@CurrentUser() user: RequisitanteProgressao, @Query('tenantId') tenantId?: string) {
    return this.progressao.listarRequisitos(this.tenantObrigatorio(user, tenantId, true));
  }

  @Put('categorias/:categoriaId')
  @Roles(...ESCRITA)
  salvarCategoria(
    @Param('categoriaId', ParseUUIDPipe) categoriaId: string, @Body() dto: SalvarRequisitoCategoriaDto,
    @CurrentUser() user: RequisitanteProgressao, @Query('tenantId') tenantId?: string,
  ) {
    return this.progressao.salvarRequisito(this.tenantObrigatorio(user, tenantId), categoriaId, dto as any, user);
  }

  // ─── Visão geral e motoristas ────────────────────────────────────────
  @Get('resumo')
  @Roles(...LEITURA)
  resumo(@CurrentUser() user: RequisitanteProgressao, @Query('tenantId') tenantId?: string) {
    return this.progressao.resumo(this.tenantObrigatorio(user, tenantId, true));
  }

  @Get('motoristas')
  @Roles(...LEITURA)
  listarMotoristas(
    @CurrentUser() user: RequisitanteProgressao, @Query('tenantId') tenantId?: string,
    @Query('busca') busca?: string, @Query('categoriaId') categoriaId?: string, @Query('status') status?: string, @Query('nivel') nivel?: string,
  ) {
    if (categoriaId) assertValidTenantIdParam(categoriaId);
    return this.progressao.listarMotoristas(this.tenantObrigatorio(user, tenantId, true), { busca, categoriaId, status, nivel });
  }

  @Get('motoristas/:id')
  @Roles(...LEITURA)
  async detalhe(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequisitanteProgressao) {
    const r = await this.progressao.detalheMotorista(id);
    this.progressao.assertTenant(r.motorista.tenantId, user);
    return r;
  }

  @Post('motoristas/:id/reavaliar')
  @Roles(...ESCRITA)
  async reavaliarMotorista(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequisitanteProgressao) {
    const atual = await this.progressao.detalheMotorista(id);
    this.progressao.assertTenant(atual.motorista.tenantId, user);
    return this.progressao.detalheMotorista(id, { recalcular: true });
  }

  @Post('motoristas/:id/categorias/:categoriaId')
  @Roles(...ESCRITA)
  conceder(
    @Param('id', ParseUUIDPipe) id: string, @Param('categoriaId', ParseUUIDPipe) categoriaId: string,
    @Body() dto: DecisaoManualDto, @CurrentUser() user: RequisitanteProgressao,
  ) {
    return this.progressao.concederManual(id, categoriaId, user, dto.motivo);
  }

  @Delete('motoristas/:id/categorias/:categoriaId')
  @Roles(...ESCRITA)
  remover(
    @Param('id', ParseUUIDPipe) id: string, @Param('categoriaId', ParseUUIDPipe) categoriaId: string,
    @Body() dto: DecisaoManualDto, @CurrentUser() user: RequisitanteProgressao,
  ) {
    return this.progressao.removerManual(id, categoriaId, user, dto?.motivo);
  }

  @Post('motoristas/:id/categorias/:categoriaId/automatico')
  @Roles(...ESCRITA)
  automatico(
    @Param('id', ParseUUIDPipe) id: string, @Param('categoriaId', ParseUUIDPipe) categoriaId: string, @CurrentUser() user: RequisitanteProgressao,
  ) {
    return this.progressao.liberarAutomatico(id, categoriaId, user);
  }

  @Post('reavaliar')
  @Roles(...ESCRITA)
  async reavaliarTenant(@CurrentUser() user: RequisitanteProgressao, @Query('tenantId') tenantId?: string) {
    const t = this.tenantObrigatorio(user, tenantId);
    return executarComoTenant(t, 'progressao:reavaliar', () => this.progressao.avaliarTenant(t));
  }

  // ─── App do motorista ────────────────────────────────────────────────
  @Get('me')
  @Roles(Role.DRIVER)
  minha(@CurrentUser() user: RequisitanteProgressao) {
    return this.progressao.detalheDoUsuarioMotorista(String(user.sub));
  }

  @Patch('me/categorias/:categoriaId')
  @Roles(Role.DRIVER)
  recebimento(
    @Param('categoriaId', ParseUUIDPipe) categoriaId: string, @Body() dto: AlterarRecebimentoDto, @CurrentUser() user: RequisitanteProgressao,
  ) {
    return this.progressao.alterarRecebimento(String(user.sub), categoriaId, dto.recebendo);
  }
}
