import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ControladoriaService } from './controladoria.service';
import { CreateCentroCustoDto, UpdateCentroCustoDto } from './dto/centro-custo.dto';
import { CreateLancamentoControladoriaDto, UpdateLancamentoControladoriaDto } from './dto/lancamento.dto';
import { TipoLancamentoControladoria } from './entities/controladoria-lancamento.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';

const CONTROLADORIA_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];

// Sem @RequireModule/ModuleAccessGuard de propósito: "controladoria" não é um
// dos módulos togglable do wizard de franquia (mesmo raciocínio já usado em
// Dashboard Corporativo/Gestão Operacional) — usar @RequireModule aqui
// bloquearia toda franquia que já passou pelo wizard, já que a chave nunca
// existiria em `Tenant.enabledModules`. Controle de acesso real fica só no
// @Roles() abaixo.
@ApiTags('Controladoria')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...CONTROLADORIA_ROLES)
@Controller('controladoria')
export class ControladoriaController {
  constructor(private readonly svc: ControladoriaService) {}

  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | undefined {
    // RBAC Closure Audit (item 3 §10): helper único fail-CLOSED — papel de
    // franquia sem tenant vinculado agora recebe 403 em vez de "escopo de rede".
    return resolveTenantScope(user, tenantIdParam);
  }

  // ─── Centros de Custo ─────────────────────────────────────────────────

  @Get('centros-custo')
  @ApiQuery({ name: 'tenantId', required: false })
  async listCentrosCusto(@CurrentUser() user: any, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listCentrosCusto(user, tenantId);
    return { success: true, data };
  }

  @Post('centros-custo')
  @ApiQuery({ name: 'tenantId', required: false })
  async createCentroCusto(@Body() dto: CreateCentroCustoDto, @CurrentUser() user: any, @Query('tenantId') tenantId?: string) {
    const escopo = this.resolveScope(user, tenantId) ?? user.tenantId;
    const data = await this.svc.createCentroCusto(escopo, dto, user);
    return { success: true, message: 'Centro de custo criado', data };
  }

  @Patch('centros-custo/:id')
  async updateCentroCusto(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCentroCustoDto, @CurrentUser() user: any) {
    const data = await this.svc.updateCentroCusto(id, dto, user);
    return { success: true, message: 'Centro de custo atualizado', data };
  }

  @Delete('centros-custo/:id')
  async removeCentroCusto(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    await this.svc.removeCentroCusto(id, user);
    return { success: true, message: 'Centro de custo removido' };
  }

  // ─── Lançamentos (Receitas Manuais / Despesas) ───────────────────────

  @Get('lancamentos')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'tipo', required: false, enum: TipoLancamentoControladoria })
  async listLancamentos(@CurrentUser() user: any, @Query('tenantId') tenantId?: string, @Query('tipo') tipo?: TipoLancamentoControladoria) {
    const data = await this.svc.listLancamentos(user, tenantId, tipo);
    return { success: true, data };
  }

  @Post('lancamentos')
  @ApiQuery({ name: 'tenantId', required: false })
  async createLancamento(@Body() dto: CreateLancamentoControladoriaDto, @CurrentUser() user: any, @Query('tenantId') tenantId?: string) {
    const escopo = this.resolveScope(user, tenantId) ?? user.tenantId;
    const data = await this.svc.createLancamento(escopo, dto, user);
    return { success: true, message: 'Lançamento criado', data };
  }

  @Patch('lancamentos/:id')
  async updateLancamento(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLancamentoControladoriaDto, @CurrentUser() user: any) {
    const data = await this.svc.updateLancamento(id, dto, user);
    return { success: true, message: 'Lançamento atualizado', data };
  }

  @Delete('lancamentos/:id')
  async removeLancamento(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    await this.svc.removeLancamento(id, user);
    return { success: true, message: 'Lançamento removido' };
  }
}
