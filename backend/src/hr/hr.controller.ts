import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { HrService } from './hr.service';
import { CreateHrDepartmentDto, UpdateHrDepartmentDto } from './dto/hr-department.dto';
import { CreateHrFuncaoDto, UpdateHrFuncaoDto } from './dto/hr-funcao.dto';
import { CreateHrEmployeeDto, UpdateHrEmployeeDto } from './dto/hr-employee.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES } from '../roles/roles.enum';

@ApiTags('Recursos Humanos')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('recursos-humanos')
@Controller('hr')
export class HrController {
  constructor(private readonly svc: HrService) {}

  // Matriz (ADMIN_ROLES) pode operar em nome de uma franquia específica passando
  // ?tenantId= ou omitir para o escopo de rede/Matriz (tenantId null). Papel de
  // franquia sempre travado no próprio tenant do token.
  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | null {
    if (ADMIN_ROLES.includes(user.role as any)) return tenantIdParam || null;
    return user.tenantId ?? null;
  }

  /* ─── Departamentos ──────────────────────────────────────────────────── */

  @Get('departamentos')
  @ApiQuery({ name: 'tenantId', required: false })
  async listDepartments(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.listDepartments(scope ?? undefined);
    return { success: true, data };
  }

  @Post('departamentos')
  @ApiQuery({ name: 'tenantId', required: false })
  async createDepartment(
    @Body() dto: CreateHrDepartmentDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub: string },
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createDepartment(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Departamento criado com sucesso', data };
  }

  @Patch('departamentos/:id')
  async updateDepartment(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHrDepartmentDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.updateDepartment(id, dto, userId);
    return { success: true, message: 'Departamento atualizado', data };
  }

  @Delete('departamentos/:id')
  async removeDepartment(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    await this.svc.removeDepartment(id, userId);
    return { success: true, message: 'Departamento removido' };
  }

  /* ─── Funções e Cargos ───────────────────────────────────────────────── */

  @Get('funcoes')
  @ApiQuery({ name: 'tenantId', required: false })
  async listFuncoes(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.listFuncoes(scope ?? undefined);
    return { success: true, data };
  }

  @Post('funcoes')
  @ApiQuery({ name: 'tenantId', required: false })
  async createFuncao(
    @Body() dto: CreateHrFuncaoDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub: string },
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createFuncao(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Função criada com sucesso', data };
  }

  @Patch('funcoes/:id')
  async updateFuncao(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHrFuncaoDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.updateFuncao(id, dto, userId);
    return { success: true, message: 'Função atualizada', data };
  }

  @Post('funcoes/:id/duplicate')
  async duplicateFuncao(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const data = await this.svc.duplicateFuncao(id, userId);
    return { success: true, message: 'Função duplicada com sucesso', data };
  }

  @Delete('funcoes/:id')
  async removeFuncao(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    await this.svc.removeFuncao(id, userId);
    return { success: true, message: 'Função removida' };
  }

  /* ─── Funcionários ───────────────────────────────────────────────────── */

  @Get('funcionarios')
  @ApiQuery({ name: 'tenantId', required: false })
  async listEmployees(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.listEmployees(scope ?? undefined);
    return { success: true, data };
  }

  @Get('funcionarios/:id')
  async getEmployee(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.svc.getEmployee(id);
    return { success: true, data };
  }

  @Post('funcionarios')
  @ApiQuery({ name: 'tenantId', required: false })
  async createEmployee(
    @Body() dto: CreateHrEmployeeDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub: string },
    @Query('tenantId') tenantId?: string,
  ) {
    const { employee, senhaGerada } = await this.svc.createEmployee(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Funcionário cadastrado com sucesso', data: { ...employee, senhaGerada } };
  }

  @Patch('funcionarios/:id')
  async updateEmployee(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHrEmployeeDto, @CurrentUser('sub') userId: string) {
    const { employee, senhaGerada } = await this.svc.updateEmployee(id, dto, userId);
    return { success: true, message: 'Funcionário atualizado', data: { ...employee, senhaGerada } };
  }

  @Delete('funcionarios/:id')
  async removeEmployee(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    await this.svc.removeEmployee(id, userId);
    return { success: true, message: 'Funcionário removido' };
  }

  @Post('funcionarios/:id/bloquear')
  async bloquear(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const data = await this.svc.bloquearAcesso(id, userId);
    return { success: true, message: 'Acesso bloqueado', data };
  }

  @Post('funcionarios/:id/desbloquear')
  async desbloquear(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const data = await this.svc.desbloquearAcesso(id, userId);
    return { success: true, message: 'Acesso desbloqueado', data };
  }

  @Post('funcionarios/:id/resetar-senha')
  async resetarSenha(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const { employee, senhaGerada } = await this.svc.resetarSenha(id, userId);
    return { success: true, message: 'Senha redefinida e enviada por e-mail', data: { ...employee, senhaGerada } };
  }

  @Post('funcionarios/:id/reenviar-credenciais')
  async reenviarCredenciais(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const { employee, senhaGerada } = await this.svc.reenviarCredenciais(id, userId);
    return { success: true, message: 'Credenciais reenviadas por e-mail', data: { ...employee, senhaGerada } };
  }
}
