import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AccountingService } from './accounting.service';
import { CreateAccountingFirmDto, UpdateAccountingFirmDto } from './dto/accounting-firm.dto';
import { CreateAccountingUserDto, UpdateAccountingUserDto } from './dto/accounting-user.dto';
import { UploadAccountingDocumentDto } from './dto/accounting-document.dto';
import { CreateFiscalObligationDto, UpdateFiscalObligationDto } from './dto/fiscal-obligation.dto';
import { CreatePayrollEntryDto, UpdatePayrollEntryDto } from './dto/payroll-entry.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES } from '../roles/roles.enum';

@ApiTags('Contabilidade')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('contabilidade')
@Controller('accounting')
export class AccountingController {
  constructor(private readonly svc: AccountingService) {}

  // Matriz (ADMIN_ROLES) pode operar em nome de uma franquia específica passando
  // ?tenantId= ou omitir para o escopo de rede/Matriz (tenantId null). Papel de
  // franquia sempre travado no próprio tenant do token.
  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | null {
    if (ADMIN_ROLES.includes(user.role as any)) return tenantIdParam || null;
    return user.tenantId ?? null;
  }

  /* ─── Escritórios Contábeis ──────────────────────────────────────────── */

  @Get('escritorios')
  @ApiQuery({ name: 'tenantId', required: false })
  async listFirms(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.listFirms(scope ?? undefined);
    return { success: true, data };
  }

  @Get('escritorios/:id')
  async getFirm(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.svc.getFirm(id);
    return { success: true, data };
  }

  @Post('escritorios')
  @ApiQuery({ name: 'tenantId', required: false })
  async createFirm(
    @Body() dto: CreateAccountingFirmDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub: string },
    @Query('tenantId') tenantId?: string,
  ) {
    const { firm, senhaGerada } = await this.svc.createFirm(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Escritório contábil cadastrado com sucesso', data: { ...firm, senhaGerada } };
  }

  @Patch('escritorios/:id')
  async updateFirm(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAccountingFirmDto, @CurrentUser('sub') userId: string) {
    const { firm, senhaGerada } = await this.svc.updateFirm(id, dto, userId);
    return { success: true, message: 'Escritório contábil atualizado', data: { ...firm, senhaGerada } };
  }

  @Delete('escritorios/:id')
  async removeFirm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    await this.svc.removeFirm(id, userId);
    return { success: true, message: 'Escritório contábil removido' };
  }

  @Post('escritorios/:id/ativar')
  async ativarFirm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const data = await this.svc.ativarFirm(id, userId);
    return { success: true, message: 'Escritório ativado', data };
  }

  @Post('escritorios/:id/desativar')
  async desativarFirm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const data = await this.svc.desativarFirm(id, userId);
    return { success: true, message: 'Escritório desativado', data };
  }

  @Post('escritorios/:id/bloquear')
  async bloquear(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const data = await this.svc.bloquearAcesso(id, userId);
    return { success: true, message: 'Acesso bloqueado', data };
  }

  @Post('escritorios/:id/desbloquear')
  async desbloquear(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const data = await this.svc.desbloquearAcesso(id, userId);
    return { success: true, message: 'Acesso desbloqueado', data };
  }

  @Post('escritorios/:id/resetar-senha')
  async resetarSenha(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const { firm, senhaGerada } = await this.svc.resetarSenha(id, userId);
    return { success: true, message: 'Senha redefinida e enviada por e-mail', data: { ...firm, senhaGerada } };
  }

  @Post('escritorios/:id/reenviar-credenciais')
  async reenviarCredenciais(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const { firm, senhaGerada } = await this.svc.reenviarCredenciais(id, userId);
    return { success: true, message: 'Credenciais reenviadas por e-mail', data: { ...firm, senhaGerada } };
  }

  /* ─── Usuários Contábeis ─────────────────────────────────────────────── */

  @Get('usuarios')
  @ApiQuery({ name: 'tenantId', required: false })
  async listAccountingUsers(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.listAccountingUsers(scope ?? undefined);
    return { success: true, data };
  }

  @Post('usuarios')
  @ApiQuery({ name: 'tenantId', required: false })
  async createAccountingUser(
    @Body() dto: CreateAccountingUserDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub: string },
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createAccountingUser(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Usuário contábil cadastrado com sucesso', data };
  }

  @Patch('usuarios/:id')
  async updateAccountingUser(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAccountingUserDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.updateAccountingUser(id, dto, userId);
    return { success: true, message: 'Usuário contábil atualizado', data };
  }

  @Delete('usuarios/:id')
  async removeAccountingUser(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    await this.svc.removeAccountingUser(id, userId);
    return { success: true, message: 'Usuário contábil removido' };
  }

  /* ─── Documentos Contábeis ───────────────────────────────────────────── */

  @Get('documentos')
  @ApiQuery({ name: 'tenantId', required: false })
  async listDocuments(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.listDocuments(scope ?? undefined);
    return { success: true, data };
  }

  @Post('documentos')
  @ApiQuery({ name: 'tenantId', required: false })
  async uploadDocument(
    @Body() dto: UploadAccountingDocumentDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub: string },
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.uploadDocument(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Documento enviado com sucesso', data };
  }

  @Delete('documentos/:id')
  async removeDocument(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    await this.svc.removeDocument(id, userId);
    return { success: true, message: 'Documento removido' };
  }

  /* ─── Obrigações Fiscais ─────────────────────────────────────────────── */

  @Get('obrigacoes-fiscais')
  @ApiQuery({ name: 'tenantId', required: false })
  async listObligations(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.listObligations(scope ?? undefined);
    return { success: true, data };
  }

  @Post('obrigacoes-fiscais')
  @ApiQuery({ name: 'tenantId', required: false })
  async createObligation(
    @Body() dto: CreateFiscalObligationDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub: string },
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createObligation(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Obrigação fiscal cadastrada com sucesso', data };
  }

  @Patch('obrigacoes-fiscais/:id')
  async updateObligation(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFiscalObligationDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.updateObligation(id, dto, userId);
    return { success: true, message: 'Obrigação fiscal atualizada', data };
  }

  @Delete('obrigacoes-fiscais/:id')
  async removeObligation(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    await this.svc.removeObligation(id, userId);
    return { success: true, message: 'Obrigação fiscal removida' };
  }

  /* ─── Folha de Pagamento ─────────────────────────────────────────────── */

  @Get('folha-pagamento')
  @ApiQuery({ name: 'tenantId', required: false })
  async listPayroll(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.listPayroll(scope ?? undefined);
    return { success: true, data };
  }

  @Post('folha-pagamento')
  @ApiQuery({ name: 'tenantId', required: false })
  async createPayrollEntry(
    @Body() dto: CreatePayrollEntryDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub: string },
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createPayrollEntry(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Lançamento de folha criado com sucesso', data };
  }

  @Patch('folha-pagamento/:id')
  async updatePayrollEntry(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePayrollEntryDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.updatePayrollEntry(id, dto, userId);
    return { success: true, message: 'Lançamento de folha atualizado', data };
  }

  @Delete('folha-pagamento/:id')
  async removePayrollEntry(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    await this.svc.removePayrollEntry(id, userId);
    return { success: true, message: 'Lançamento de folha removido' };
  }
}
