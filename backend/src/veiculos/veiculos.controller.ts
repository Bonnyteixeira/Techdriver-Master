import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query, Req,
  UseGuards, ParseUUIDPipe, ParseEnumPipe, HttpCode, HttpStatus,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { VeiculosService, RequestingUser } from './veiculos.service';
import { CreateVeiculoDto } from './dto/create-veiculo.dto';
import { UpdateVeiculoDto } from './dto/update-veiculo.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { VeiculoCategoria, VeiculoStatus } from './entities/veiculo.entity';
import { assertValidTenantIdParam } from '../common/utils/tenant-scope.util';

const VEICULO_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];
// Fechamento pra produção (2026-09-22) — Central Operacional Live (achado do
// Gate Adversarial: "FRANCHISEE 403") consome GET /veiculos pra montar o
// dashboard ao vivo da própria franquia. FRANCHISEE só entra na LISTAGEM
// (leitura, sempre travada no próprio tenant) — nunca nos endpoints de
// gestão de veículo, que continuam só pra TENANT_ADMIN/MANAGER.
const VEICULO_READ_ROLES = [...VEICULO_ROLES, Role.FRANCHISEE];

@ApiTags('Veículos')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('veiculos')
@Controller('veiculos')
export class VeiculosController {
  constructor(private readonly veicService: VeiculosService) {}

  @Get()
  @Roles(...VEICULO_READ_ROLES)
  @ApiOperation({ summary: 'Listar veículos' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'motoristaId', required: false })
  @ApiQuery({ name: 'categoria', required: false, enum: VeiculoCategoria })
  @ApiQuery({ name: 'status', required: false, enum: VeiculoStatus })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('motoristaId') motoristaId?: string,
    // Gate adversarial Central Operacional Live (F-03): categoria/status
    // inválidos chegavam até a query TypeORM contra colunas enum e viravam
    // 500 (QueryFailedError não capturado), nunca SQL injection (bind
    // parametrizado). ParseEnumPipe valida antes do service — 400 limpo.
    @Query('categoria', new ParseEnumPipe(VeiculoCategoria, { optional: true })) categoria?: VeiculoCategoria,
    @Query('status', new ParseEnumPipe(VeiculoStatus, { optional: true })) status?: VeiculoStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    // GATE IA & INSIGHTS (segurança): tenantId malformado de um papel Matriz
    // (MASTER_ROLES, mesmo `adminRoles` usado pelo scopedTenantId local deste
    // módulo) → 400, não 500. Franquia tem o parâmetro ignorado de qualquer forma.
    if (MASTER_ROLES.includes(user.role)) assertValidTenantIdParam(tenantId);
    const result = await this.veicService.findAll(user, tenantId, motoristaId, categoria, status, +page, +limit);
    return { success: true, ...result };
  }

  @Get('stats')
  @Roles(...VEICULO_ROLES)
  @ApiOperation({ summary: 'Estatísticas de veículos' })
  async getStats(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.veicService.getStats(user, tenantId);
    return { success: true, data };
  }

  // Tela "Informações do Veículo" (app mobile) — rota de UM segmento fixo,
  // precisa vir ANTES de GET ':id' no registro (mesmo achado real já
  // documentado em MotoristasController pra 'me'/'oferta-pendente' etc.).
  @Get('me')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Veículo vinculado ao motorista logado, com categoria dinâmica resolvida' })
  async getMeu(@CurrentUser('sub') userId: string) {
    const data = await this.veicService.getMeu(userId);
    return { success: true, data };
  }

  @Get(':id')
  @Roles(...VEICULO_ROLES)
  @ApiOperation({ summary: 'Buscar veículo por ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.veicService.findOne(id, user);
    return { success: true, data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @Throttle({ default: { limit: 30, ttl: 60000 } }) // V-11 — coerente com rotas admin de cadastro
  @ApiOperation({ summary: 'Cadastrar veículo' })
  async create(@Body() dto: CreateVeiculoDto, @CurrentUser() user: RequestingUser) {
    const data = await this.veicService.create(dto, user);
    return { success: true, message: 'Veículo cadastrado com sucesso', data };
  }

  @Patch(':id')
  @Roles(...VEICULO_ROLES)
  @ApiOperation({ summary: 'Atualizar veículo' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateVeiculoDto, @CurrentUser() user: RequestingUser) {
    const data = await this.veicService.update(id, dto, user);
    return { success: true, message: 'Veículo atualizado', data };
  }

  @Patch(':id/activate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Ativar veículo' })
  async activate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.veicService.activate(id, user);
    return { success: true, message: 'Veículo ativado', data };
  }

  @Patch(':id/manutencao')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Colocar veículo em manutenção' })
  async manutencao(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.veicService.setManutencao(id, user);
    return { success: true, message: 'Veículo em manutenção', data };
  }

  @Patch(':id/block')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Bloquear veículo' })
  async block(@Param('id', ParseUUIDPipe) id: string, @Body() body: { reason: string }, @CurrentUser() user: RequestingUser) {
    const data = await this.veicService.block(id, body.reason, user);
    return { success: true, message: 'Veículo bloqueado', data };
  }

  @Patch(':id/vincular/:motoristaId')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @Throttle({ default: { limit: 30, ttl: 60000 } }) // V-11
  @ApiOperation({ summary: 'Vincular veículo a motorista' })
  async vincular(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('motoristaId', ParseUUIDPipe) motoristaId: string,
    @CurrentUser() user: RequestingUser,
  ) {
    const data = await this.veicService.vincularMotorista(id, motoristaId, user);
    return { success: true, message: 'Veículo vinculado ao motorista', data };
  }

  @Delete(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remover veículo (soft delete)' })
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser, @Req() req: Request) {
    await this.veicService.softDelete(id, user, req.ip);
    return { success: true, message: 'Veículo removido' };
  }
}
