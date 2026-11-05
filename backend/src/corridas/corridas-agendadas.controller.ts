import { Controller, Get, Post, Patch, Delete, Body, Param, Query, Req, UseGuards, ParseUUIDPipe, HttpCode, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import { ApiTags, ApiBearerAuth, ApiQuery, ApiOperation } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CorridasAgendadasService } from './corridas-agendadas.service';
import { CreateCorridaAgendadaDto } from './dto/create-corrida-agendada.dto';
import { AgendarCorridaPassageiroDto } from './dto/agendar-corrida-passageiro.dto';
import { UpdateCorridaAgendadaDto } from './dto/update-corrida-agendada.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';

const CORRIDA_MGMT_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.SUPPORT_ADMIN];

@ApiTags('Corridas — Agendadas')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...CORRIDA_MGMT_ROLES)
@RequireModule('corridas')
@Controller('corridas/agendadas')
export class CorridasAgendadasController {
  constructor(private readonly svc: CorridasAgendadasService) {}

  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | undefined {
    // RBAC Closure Audit (item 3 §10): helper único fail-CLOSED — papel de
    // franquia sem tenant vinculado agora recebe 403 em vez de "escopo de rede".
    return resolveTenantScope(user, tenantIdParam);
  }

  // ─── RN-078 — agendamento pelo passageiro (app) ──────────────────────────
  // Rotas próprias do PASSAGEIRO (o @Roles do método substitui o da classe):
  // passageiro e tenant sempre do JWT, só os próprios agendamentos. Declaradas
  // antes das rotas com `:id` (ordem de rota do Nest).

  @Get('minhas')
  @Roles(Role.PASSENGER)
  @ApiOperation({ summary: 'Agendamentos do passageiro logado' })
  async listarMinhas(@CurrentUser() user: { role: Role; tenantId?: string | null; sub: string }) {
    const data = await this.svc.listarDoPassageiro(user);
    return { success: true, data };
  }

  @Post('minhas')
  @Roles(Role.PASSENGER)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Agendar corrida (cotação com agendadoPara obrigatória — preço travado)' })
  async agendarMinha(
    @Body() dto: AgendarCorridaPassageiroDto,
    @CurrentUser() user: { role: Role; tenantId?: string | null; sub: string },
    @Req() req: Request,
  ) {
    const data = await this.svc.criarPeloPassageiro(dto, user, req.ip);
    return { success: true, message: 'Corrida agendada', data };
  }

  @Delete('minhas/:id')
  @Roles(Role.PASSENGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancelar um agendamento do próprio passageiro' })
  async cancelarMinha(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { role: Role; tenantId?: string | null; sub: string },
    @Req() req: Request,
  ) {
    const data = await this.svc.cancelarPeloPassageiro(id, user, req.ip);
    return { success: true, message: 'Agendamento cancelado', data };
  }

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  async list(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.list(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Post()
  async create(
    @Body() dto: CreateCorridaAgendadaDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub: string },
    @Req() req: Request,
  ) {
    const data = await this.svc.create(dto, user as any, req.ip);
    return { success: true, message: 'Corrida agendada', data };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCorridaAgendadaDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub: string },
    @Req() req: Request,
  ) {
    const data = await this.svc.update(id, dto, user as any, req.ip);
    return { success: true, message: 'Agendamento atualizado', data };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub: string },
    @Req() req: Request,
  ) {
    const data = await this.svc.cancel(id, user as any, req.ip);
    return { success: true, message: 'Agendamento cancelado', data };
  }
}
