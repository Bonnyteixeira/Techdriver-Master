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

// GATE 7 — dois conjuntos de papéis:
//  MANAGE = quem CONFIGURA o vínculo (cadastra escritório, provisiona/reseta
//    login, bloqueia, folha de pagamento, obrigações). Só a Matriz e a gestão
//    da própria franquia. RBAC Closure §10: SUPPORT_ADMIN fora.
//  READ = MANAGE + CONTADOR (o escritório externo). O contador LÊ os dados
//    contábeis autorizados da sua franquia e baixa documentos — nunca
//    configura, nunca escreve, nunca opera a franquia. CONTADOR só existe em
//    @Roles() aqui; o RolesGuard barra o papel em qualquer outro controller.
const ACCOUNTING_MANAGE_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];
const ACCOUNTING_READ_ROLES = [...ACCOUNTING_MANAGE_ROLES, Role.CONTADOR];

@ApiTags('Contabilidade')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...ACCOUNTING_READ_ROLES)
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

  @Roles(...ACCOUNTING_MANAGE_ROLES)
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

  @Roles(...ACCOUNTING_MANAGE_ROLES)
  @Patch('escritorios/:id')
  async updateFirm(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAccountingFirmDto, @CurrentUser() user: RequestingUser) {
    const { firm, senhaGerada } = await this.svc.updateFirm(id, dto, user);
    return { success: true, message: 'Escritório contábil atualizado', data: { ...firm, senhaGerada } };
  }

  @Roles(...ACCOUNTING_MANAGE_ROLES)
  @Delete('escritorios/:id')
  async removeFirm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeFirm(id, user);
    return { success: true, message: 'Escritório contábil removido' };
  }

  @Roles(...ACCOUNTING_MANAGE_ROLES)
  @Post('escritorios/:id/ativar')
  async ativarFirm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.ativarFirm(id, user);
    return { success: true, message: 'Escritório ativado', data };
  }

  @Roles(...ACCOUNTING_MANAGE_ROLES)
  @Post('escritorios/:id/desativar')
  async desativarFirm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.desativarFirm(id, user);
    return { success: true, message: 'Escritório desativado', data };
  }

  @Roles(...ACCOUNTING_MANAGE_ROLES)
  @Post('escritorios/:id/bloquear')
  async bloquear(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.bloquearAcesso(id, user);
    return { success: true, message: 'Acesso bloqueado', data };
  }

  @Roles(...ACCOUNTING_MANAGE_ROLES)
  @Post('escritorios/:id/desbloquear')
  async desbloquear(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.desbloquearAcesso(id, user);
    return { success: true, message: 'Acesso desbloqueado', data };
  }

  @Roles(...ACCOUNTING_MANAGE_ROLES)
  @Post('escritorios/:id/resetar-senha')
  async resetarSenha(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const { firm, senhaGerada } = await this.svc.resetarSenha(id, user);
    return { success: true, message: 'Senha redefinida e enviada por e-mail', data: { ...firm, senhaGerada } };
  }

  @Roles(...ACCOUNTING_MANAGE_ROLES)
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

  @Roles(...ACCOUNTING_MANAGE_ROLES)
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

  @Roles(...ACCOUNTING_MANAGE_ROLES)
  @Patch('usuarios/:id')
  async updateAccountingUser(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAccountingUserDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateAccountingUser(id, dto, user);
    return { success: true, message: 'Usuário contábil atualizado', data };
  }

  @Roles(...ACCOUNTING_MANAGE_ROLES)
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

  // GATE 7 (CTB-006) — único caminho para o binário do documento. Tenant-scoped
  // no service + registra CONTAB_DOCUMENTO_DOWNLOAD na auditoria a cada acesso.
  @Get('documentos/:id/download')
  async downloadDocument(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const doc = await this.svc.getDocumentForDownload(id, user);
    return { success: true, data: { nome: doc.nome, tipoArquivo: doc.tipoArquivo, arquivo: doc.arquivo } };
  }

  @Roles(...ACCOUNTING_MANAGE_ROLES)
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

  @Roles(...ACCOUNTING_MANAGE_ROLES)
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

  @Roles(...ACCOUNTING_MANAGE_ROLES)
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

  @Roles(...ACCOUNTING_MANAGE_ROLES)
  @Patch('obrigacoes-fiscais/:id')
  async updateObligation(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFiscalObligationDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateObligation(id, dto, user);
    return { success: true, message: 'Obrigação fiscal atualizada', data };
  }

  @Roles(...ACCOUNTING_MANAGE_ROLES)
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

  @Roles(...ACCOUNTING_MANAGE_ROLES)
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

  @Roles(...ACCOUNTING_MANAGE_ROLES)
  @Patch('folha-pagamento/:id')
  async updatePayrollEntry(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePayrollEntryDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updatePayrollEntry(id, dto, user);
    return { success: true, message: 'Lançamento de folha atualizado', data };
  }

  @Roles(...ACCOUNTING_MANAGE_ROLES)
  @Delete('folha-pagamento/:id')
  async removePayrollEntry(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removePayrollEntry(id, user);
    return { success: true, message: 'Lançamento de folha removido' };
  }
}
