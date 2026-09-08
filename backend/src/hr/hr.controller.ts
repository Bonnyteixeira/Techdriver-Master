import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { HrService, RequestingUser } from './hr.service';
import { CreateHrDepartmentDto, UpdateHrDepartmentDto } from './dto/hr-department.dto';
import { CreateHrFuncaoDto, UpdateHrFuncaoDto } from './dto/hr-funcao.dto';
import { CreateHrEmployeeDto, UpdateHrEmployeeDto } from './dto/hr-employee.dto';
import { UpdateHrPolicyDto } from './dto/hr-policy.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScopeOrNull, MASTER_ROLES } from '../common/utils/tenant-scope.util';

// GATE HR — Configurações real enforcement: política de segurança do
// tenant (MFA obrigatório, política de senha, tempo de sessão, etc.) é
// administração sensível — restrita à Matriz e ao dono da franquia
// (TENANT_ADMIN), igual à decisão já tomada para RH como um todo mas mais
// estreita ainda (MANAGER/FRANCHISEE não mexem em política de segurança).
const HR_CONFIG_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN];

// RH lida com dados sensíveis (CPF, provisionamento de login, reset de senha) — restrito
// à Matriz (ADMIN_ROLES, sem FINANCIAL_ADMIN/AUDITOR_ADMIN que não administram RH) e aos
// papéis de gestão da própria franquia. DRIVER/PASSENGER nunca têm acesso a este módulo.
// RBAC Closure Audit (item 2 §10): SUPPORT_ADMIN REMOVIDO do RH. Administrar
// funcionários (CPF, endereço, admissão), folha e reset de senha de TODAS as
// franquias não é função de suporte — least privilege. Se um fluxo de ops
// precisar de leitura pontual de RH, isso vira grant específico, não admin geral.
const HR_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];

@ApiTags('Recursos Humanos')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...HR_ROLES)
@RequireModule('recursos-humanos')
@Controller('hr')
export class HrController {
  constructor(private readonly svc: HrService) {}

  // RBAC Closure Audit (item 3 §10): escopo fail-CLOSED via helper compartilhado.
  // Só MASTER/SUPER escolhem tenant (RH tem CPF/salário); franquia travada no
  // próprio tenant; franquia SEM tenant → 403 (nunca a rede inteira).
  private resolveScope(user: RequestingUser, tenantIdParam?: string): string | null {
    return resolveTenantScopeOrNull(user, tenantIdParam, { adminRoles: MASTER_ROLES });
  }

  /* ─── Departamentos ──────────────────────────────────────────────────── */

  @Get('departamentos')
  @ApiQuery({ name: 'tenantId', required: false })
  async listDepartments(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.listDepartments(scope ?? undefined);
    return { success: true, data };
  }

  @Post('departamentos')
  @ApiQuery({ name: 'tenantId', required: false })
  async createDepartment(
    @Body() dto: CreateHrDepartmentDto,
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createDepartment(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Departamento criado com sucesso', data };
  }

  @Patch('departamentos/:id')
  async updateDepartment(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHrDepartmentDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateDepartment(id, dto, user);
    return { success: true, message: 'Departamento atualizado', data };
  }

  @Delete('departamentos/:id')
  async removeDepartment(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeDepartment(id, user);
    return { success: true, message: 'Departamento removido' };
  }

  /* ─── Funções e Cargos ───────────────────────────────────────────────── */

  @Get('funcoes')
  @ApiQuery({ name: 'tenantId', required: false })
  async listFuncoes(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.listFuncoes(scope ?? undefined);
    return { success: true, data };
  }

  @Post('funcoes')
  @ApiQuery({ name: 'tenantId', required: false })
  async createFuncao(
    @Body() dto: CreateHrFuncaoDto,
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createFuncao(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Função criada com sucesso', data };
  }

  @Patch('funcoes/:id')
  async updateFuncao(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHrFuncaoDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateFuncao(id, dto, user);
    return { success: true, message: 'Função atualizada', data };
  }

  @Post('funcoes/:id/duplicate')
  async duplicateFuncao(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.duplicateFuncao(id, user);
    return { success: true, message: 'Função duplicada com sucesso', data };
  }

  @Delete('funcoes/:id')
  async removeFuncao(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeFuncao(id, user);
    return { success: true, message: 'Função removida' };
  }

  /* ─── Funcionários ───────────────────────────────────────────────────── */

  @Get('funcionarios')
  @ApiQuery({ name: 'tenantId', required: false })
  async listEmployees(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.listEmployees(scope ?? undefined);
    return { success: true, data };
  }

  @Get('funcionarios/:id')
  async getEmployee(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.getEmployee(id, user);
    return { success: true, data };
  }

  @Post('funcionarios')
  @ApiQuery({ name: 'tenantId', required: false })
  async createEmployee(
    @Body() dto: CreateHrEmployeeDto,
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
  ) {
    const { employee, senhaGerada } = await this.svc.createEmployee(this.resolveScope(user, tenantId), dto, user);
    return { success: true, message: 'Funcionário cadastrado com sucesso', data: { ...employee, senhaGerada } };
  }

  @Patch('funcionarios/:id')
  async updateEmployee(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHrEmployeeDto, @CurrentUser() user: RequestingUser) {
    const { employee, senhaGerada } = await this.svc.updateEmployee(id, dto, user);
    return { success: true, message: 'Funcionário atualizado', data: { ...employee, senhaGerada } };
  }

  @Delete('funcionarios/:id')
  async removeEmployee(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeEmployee(id, user);
    return { success: true, message: 'Funcionário removido' };
  }

  @Post('funcionarios/:id/bloquear')
  async bloquear(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.bloquearAcesso(id, user);
    return { success: true, message: 'Acesso bloqueado', data };
  }

  @Post('funcionarios/:id/desbloquear')
  async desbloquear(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.desbloquearAcesso(id, user);
    return { success: true, message: 'Acesso desbloqueado', data };
  }

  @Post('funcionarios/:id/resetar-senha')
  async resetarSenha(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const { employee, senhaGerada } = await this.svc.resetarSenha(id, user);
    return { success: true, message: 'Senha redefinida e enviada por e-mail', data: { ...employee, senhaGerada } };
  }

  @Post('funcionarios/:id/reenviar-credenciais')
  async reenviarCredenciais(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const { employee, senhaGerada } = await this.svc.reenviarCredenciais(id, user);
    return { success: true, message: 'Credenciais reenviadas por e-mail', data: { ...employee, senhaGerada } };
  }

  /* ─── Configurações (GATE HR — real enforcement) ────────────────────────
   * Restrito a HR_CONFIG_ROLES (mais estreito que HR_ROLES da classe) —
   * política de segurança do tenant não é administração de MANAGER/FRANCHISEE. */

  @Get('configuracoes')
  @Roles(...HR_CONFIG_ROLES)
  @ApiQuery({ name: 'tenantId', required: false })
  async getConfiguracoes(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.getPolicy(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Patch('configuracoes')
  @Roles(...HR_CONFIG_ROLES)
  @ApiQuery({ name: 'tenantId', required: false })
  async updateConfiguracoes(
    @Body() dto: UpdateHrPolicyDto,
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
  ) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.updatePolicy(scope, dto, user.sub, user.role);
    return { success: true, message: 'Configurações atualizadas', data };
  }
}
