import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query, Ip, Res, UseGuards, ParseUUIDPipe,
} from '@nestjs/common';
import { Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { CentralAtendimentoService, Requester, PeriodoDashboard } from './central-atendimento.service';
import {
  CriarAtendimentoDto, CancelarAtendimentoDto,
  CriarClienteFrequenteDto, AtualizarClienteFrequenteDto,
  AtualizarConfiguracaoDto, ExportarCsvDto, ListarAtendimentosQueryDto,
} from './dto/central-atendimento.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { assertValidTenantIdParam } from '../common/utils/tenant-scope.util';
import { ADMIN_ROLES, CENTRAL_ATENDIMENTO_ROLES, Role } from '../roles/roles.enum';

type JwtUser = { role: Role | string; tenantId?: string | null; sub: string };

function toRequester(user: JwtUser, ip?: string): Requester {
  return { role: user.role as Role, tenantId: user.tenantId, sub: user.sub, ip };
}

@ApiTags('Central de Atendimento')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...CENTRAL_ATENDIMENTO_ROLES)
@RequireModule('central-atendimento')
@Controller('central-atendimento')
export class CentralAtendimentoController {
  constructor(private readonly svc: CentralAtendimentoService) {}

  // ─── Dashboard ───────────────────────────────────────────────────────
  @Get('dashboard')
  @ApiOperation({ summary: 'Indicadores reais da Central (sem localStorage, sem agregação no frontend)' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'periodo', required: false, enum: ['Hoje', '7 Dias', '30 Dias', '90 Dias', '12 Meses'] })
  async dashboard(
    @CurrentUser() user: JwtUser,
    @Query('tenantId') tenantId?: string,
    @Query('periodo') periodo?: PeriodoDashboard,
    @Ip() ip?: string,
  ) {
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(tenantId);
    const data = await this.svc.dashboard(tenantId, toRequester(user, ip), periodo);
    return { success: true, data };
  }

  // ─── Nova Solicitação ────────────────────────────────────────────────
  @Post('atendimentos')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Registrar atendimento — cria a corrida (DispatchService assume) ou o agendamento e grava o registro' })
  async criarAtendimento(@Body() dto: CriarAtendimentoDto, @CurrentUser() user: JwtUser, @Ip() ip?: string) {
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(dto.tenantId);
    const data = await this.svc.criarAtendimento(dto, toRequester(user, ip));
    return { success: true, message: 'Atendimento registrado com sucesso', data };
  }

  @Get('atendimentos')
  @ApiOperation({ summary: 'Histórico / fila de atendimentos (tenant-scoped, com valor faturado real)' })
  async listarAtendimentos(@Query() query: ListarAtendimentosQueryDto, @CurrentUser() user: JwtUser, @Ip() ip?: string) {
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(query.tenantId);
    const result = await this.svc.listarAtendimentos(query, toRequester(user, ip));
    return { success: true, ...result };
  }

  @Patch('atendimentos/:id/cancelar')
  @ApiOperation({ summary: 'Cancelar um atendimento (não cancela a corrida — use o fluxo de corridas para isso)' })
  async cancelarAtendimento(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelarAtendimentoDto,
    @CurrentUser() user: JwtUser,
    @Ip() ip?: string,
  ) {
    const data = await this.svc.cancelarAtendimento(id, dto, toRequester(user, ip));
    return { success: true, message: 'Atendimento cancelado', data };
  }

  // ─── Clientes Frequentes ─────────────────────────────────────────────
  @Get('clientes-frequentes')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'busca', required: false })
  async listarClientes(
    @CurrentUser() user: JwtUser,
    @Query('tenantId') tenantId?: string,
    @Query('busca') busca?: string,
  ) {
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(tenantId);
    const data = await this.svc.listarClientesFrequentes(tenantId, busca, toRequester(user));
    return { success: true, data };
  }

  @Post('clientes-frequentes')
  async criarCliente(@Body() dto: CriarClienteFrequenteDto, @CurrentUser() user: JwtUser, @Ip() ip?: string) {
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(dto.tenantId);
    const data = await this.svc.criarClienteFrequente(dto, toRequester(user, ip));
    return { success: true, message: 'Cliente frequente cadastrado', data };
  }

  @Patch('clientes-frequentes/:id')
  async atualizarCliente(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarClienteFrequenteDto,
    @CurrentUser() user: JwtUser,
    @Ip() ip?: string,
  ) {
    const data = await this.svc.atualizarClienteFrequente(id, dto, toRequester(user, ip));
    return { success: true, message: 'Cliente frequente atualizado', data };
  }

  @Delete('clientes-frequentes/:id')
  async removerCliente(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtUser, @Ip() ip?: string) {
    await this.svc.removerClienteFrequente(id, toRequester(user, ip));
    return { success: true, message: 'Cliente frequente removido' };
  }

  // ─── Configuração ────────────────────────────────────────────────────
  @Get('configuracao')
  @ApiQuery({ name: 'tenantId', required: false })
  async getConfig(@CurrentUser() user: JwtUser, @Query('tenantId') tenantId?: string) {
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(tenantId);
    const data = await this.svc.getConfiguracao(tenantId, toRequester(user));
    return { success: true, data };
  }

  @Patch('configuracao')
  async atualizarConfig(@Body() dto: AtualizarConfiguracaoDto, @CurrentUser() user: JwtUser, @Ip() ip?: string) {
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(dto.tenantId);
    const data = await this.svc.atualizarConfiguracao(dto, toRequester(user, ip));
    return { success: true, message: 'Configurações salvas', data };
  }

  // ─── Exportação CSV (server-side, auditada) ──────────────────────────
  @Post('exportar')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Gera o CSV no servidor e registra a exportação na trilha de auditoria' })
  async exportar(
    @Body() dto: ExportarCsvDto,
    @CurrentUser() user: JwtUser,
    @Res({ passthrough: true }) res: Response,
    @Ip() ip?: string,
  ) {
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(dto.tenantId);
    const { filename, csv } = await this.svc.exportarCsv(dto, toRequester(user, ip));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return csv;
  }
}
