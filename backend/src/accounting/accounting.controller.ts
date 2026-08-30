import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AccountingService, RequestingUser } from './accounting.service';
import { CreateAccountingFirmDto, UpdateAccountingFirmDto } from './dto/accounting-firm.dto';
import { CreateAccountingUserDto, UpdateAccountingUserDto } from './dto/accounting-user.dto';
import { UploadAccountingDocumentDto } from './dto/accounting-document.dto';
import { CreateFiscalObligationDto, UpdateFiscalObligationDto } from './dto/fiscal-obligation.dto';
import { CreatePayrollEntryDto, UpdatePayrollEntryDto } from './dto/payroll-entry.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScopeOrNull, MASTER_ROLES } from '../common/utils/tenant-scope.util';

// Contabilidade lida com dados sensíveis (provisionamento de login, reset de senha,
// folha de pagamento) — restrito à Matriz (ADMIN_ROLES) e aos papéis de gestão da
// própria franquia, mesmo conjunto usado em HR. DRIVER/PASSENGER nunca têm acesso.
const ACCOUNTING_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE]; // RBAC Closure §10: SUPPORT_ADMIN removido — folha/tributos de todas as franquias não é escopo de suporte.

@ApiTags('Contabilidade')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...ACCOUNTING_ROLES)
@RequireModule('contabilidade')
@Controller('accounting')
export class AccountingController {
  constructor(private readonly svc: AccountingService) {}

  // RBAC Closure Audit (item 3 §10): escopo fail-CLOSED via helper compartilhado.
  private resolveScope(user: RequestingUser, tenantIdParam?: string): string | null {
    return resolveTenantScopeOrNull(user, tenantIdParam, { adminRoles: MASTER_ROLES });
  }

  /* ─── Escritórios Contábeis ──────────────────────────────────────────── */

  @Get('escritorios')
  @ApiQuery({ name: 'tenantId', required: false })
  async listFirms(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.listFirms(scope ?? undefined);
    return { success: true, data };
  }

  @Get('escritorios/:id')
  async getFirm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.getFirm(id, user);
    return { success: true, data };
  }

  @Post('escritorios')
  @ApiQuery({ name: 'tenantId', required: false })
  async createFirm(
    @Body() dto: CreateAccountingFirmDto,
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
  ) {
    const { firm, senhaGerada } = await this.svc.createFirm(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Escritório contábil cadastrado com sucesso', data: { ...firm, senhaGerada } };
  }

  @Patch('escritorios/:id')
  async updateFirm(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAccountingFirmDto, @CurrentUser() user: RequestingUser) {
    const { firm, senhaGerada } = await this.svc.updateFirm(id, dto, user);
    return { success: true, message: 'Escritório contábil atualizado', data: { ...firm, senhaGerada } };
  }

  @Delete('escritorios/:id')
  async removeFirm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeFirm(id, user);
    return { success: true, message: 'Escritório contábil removido' };
  }

  @Post('escritorios/:id/ativar')
  async ativarFirm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.ativarFirm(id, user);
    return { success: true, message: 'Escritório ativado', data };
  }

  @Post('escritorios/:id/desativar')
  async desativarFirm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.desativarFirm(id, user);
    return { success: true, message: 'Escritório desativado', data };
  }

  @Post('escritorios/:id/bloquear')
  async bloquear(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.bloquearAcesso(id, user);
    return { success: true, message: 'Acesso bloqueado', data };
  }

  @Post('escritorios/:id/desbloquear')
  async desbloquear(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.desbloquearAcesso(id, user);
    return { success: true, message: 'Acesso desbloqueado', data };
  }

  @Post('escritorios/:id/resetar-senha')
  async resetarSenha(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const { firm, senhaGerada } = await this.svc.resetarSenha(id, user);
    return { success: true, message: 'Senha redefinida e enviada por e-mail', data: { ...firm, senhaGerada } };
  }

  @Post('escritorios/:id/reenviar-credenciais')
  async reenviarCredenciais(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const { firm, senhaGerada } = await this.svc.reenviarCredenciais(id, user);
    return { success: true, message: 'Credenciais reenviadas por e-mail', data: { ...firm, senhaGerada } };
  }

  /* ─── Usuários Contábeis ─────────────────────────────────────────────── */

  @Get('usuarios')
  @ApiQuery({ name: 'tenantId', required: false })
  async listAccountingUsers(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.listAccountingUsers(scope ?? undefined);
    return { success: true, data };
  }

  @Post('usuarios')
  @ApiQuery({ name: 'tenantId', required: false })
  async createAccountingUser(
    @Body() dto: CreateAccountingUserDto,
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createAccountingUser(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Usuário contábil cadastrado com sucesso', data };
  }

  @Patch('usuarios/:id')
  async updateAccountingUser(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAccountingUserDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateAccountingUser(id, dto, user);
    return { success: true, message: 'Usuário contábil atualizado', data };
  }

  @Delete('usuarios/:id')
  async removeAccountingUser(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeAccountingUser(id, user);
    return { success: true, message: 'Usuário contábil removido' };
  }

  /* ─── Documentos Contábeis ───────────────────────────────────────────── */

  @Get('documentos')
  @ApiQuery({ name: 'tenantId', required: false })
  async listDocuments(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.listDocuments(scope ?? undefined);
    return { success: true, data };
  }

  @Post('documentos')
  @ApiQuery({ name: 'tenantId', required: false })
  async uploadDocument(
    @Body() dto: UploadAccountingDocumentDto,
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.uploadDocument(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Documento enviado com sucesso', data };
  }

  @Delete('documentos/:id')
  async removeDocument(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeDocument(id, user);
    return { success: true, message: 'Documento removido' };
  }

  /* ─── Obrigações Fiscais ─────────────────────────────────────────────── */

  @Get('obrigacoes-fiscais')
  @ApiQuery({ name: 'tenantId', required: false })
  async listObligations(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.listObligations(scope ?? undefined);
    return { success: true, data };
  }

  @Post('obrigacoes-fiscais')
  @ApiQuery({ name: 'tenantId', required: false })
  async createObligation(
    @Body() dto: CreateFiscalObligationDto,
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createObligation(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Obrigação fiscal cadastrada com sucesso', data };
  }

  @Patch('obrigacoes-fiscais/:id')
  async updateObligation(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFiscalObligationDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateObligation(id, dto, user);
    return { success: true, message: 'Obrigação fiscal atualizada', data };
  }

  @Delete('obrigacoes-fiscais/:id')
  async removeObligation(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeObligation(id, user);
    return { success: true, message: 'Obrigação fiscal removida' };
  }

  /* ─── Folha de Pagamento ─────────────────────────────────────────────── */

  @Get('folha-pagamento')
  @ApiQuery({ name: 'tenantId', required: false })
  async listPayroll(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.listPayroll(scope ?? undefined);
    return { success: true, data };
  }

  @Post('folha-pagamento')
  @ApiQuery({ name: 'tenantId', required: false })
  async createPayrollEntry(
    @Body() dto: CreatePayrollEntryDto,
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createPayrollEntry(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Lançamento de folha criado com sucesso', data };
  }

  @Patch('folha-pagamento/:id')
  async updatePayrollEntry(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePayrollEntryDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updatePayrollEntry(id, dto, user);
    return { success: true, message: 'Lançamento de folha atualizado', data };
  }

  @Delete('folha-pagamento/:id')
  async removePayrollEntry(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removePayrollEntry(id, user);
    return { success: true, message: 'Lançamento de folha removido' };
  }
}
