import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query, Req,
  UseGuards, ParseUUIDPipe, ParseEnumPipe, HttpCode, HttpStatus,
} from '@nestjs/common';
import type { Request } from 'express';
import { GrupoAtividadePassageiro } from './atividades.catalogo';
import { dataDaQuery } from '../common/historico-atividades/historico-atividades';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { PassageirosService, RequestingUser } from './passageiros.service';
import { CreatePassageiroDto } from './dto/create-passageiro.dto';
import { UpdatePassageiroDto } from './dto/update-passageiro.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { assertValidTenantIdParam, resolveTenantScopeOrNull } from '../common/utils/tenant-scope.util';
import { PassageiroStatus } from './entities/passageiro.entity';

const PASSAGEIRO_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];
// Fechamento pra produção (2026-09-22) — Central Operacional Live (achado do
// Gate Adversarial: "FRANCHISEE 403") consome GET /passageiros pra montar o
// dashboard ao vivo da própria franquia. FRANCHISEE só entra na LISTAGEM
// (leitura, sempre travada no próprio tenant) — nunca nos endpoints de
// gestão de passageiro, que continuam só pra TENANT_ADMIN/MANAGER.
const PASSAGEIRO_READ_ROLES = [...PASSAGEIRO_ROLES, Role.FRANCHISEE];

@ApiTags('Passageiros')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('passageiros')
@Controller('passageiros')
export class PassageirosController {
  constructor(private readonly passService: PassageirosService) {}

  @Get()
  @Roles(...PASSAGEIRO_READ_ROLES)
  @ApiOperation({ summary: 'Listar passageiros' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: PassageiroStatus })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    // Gate adversarial Central Operacional Live (F-03): mesmo achado de
    // motoristas/corridas/veiculos — status inválido virava 500 em vez de
    // 400. Aplicado aqui por completude (mesmo padrão, mesmo controller
    // family), mesmo não fazendo parte das 6 chamadas do mapa.
    @Query('status', new ParseEnumPipe(PassageiroStatus, { optional: true })) status?: PassageiroStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    // GATE IA & INSIGHTS (segurança): tenantId malformado de um papel Matriz
    // (MASTER_ROLES, mesmo `adminRoles` usado pelo scopedTenantId local deste
    // módulo) → 400, não 500. Franquia tem o parâmetro ignorado de qualquer forma.
    if (MASTER_ROLES.includes(user.role)) assertValidTenantIdParam(tenantId);
    const result = await this.passService.findAll(user, tenantId, status, +page, +limit);
    return { success: true, ...result };
  }

  @Get('stats')
  @Roles(...PASSAGEIRO_ROLES)
  @ApiOperation({ summary: 'Estatísticas de passageiros' })
  async getStats(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.passService.getStats(user, tenantId);
    return { success: true, data };
  }

  @Get('atividades')
  @Roles(...PASSAGEIRO_ROLES)
  @ApiOperation({ summary: 'Histórico de atividades dos passageiros' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'passageiroId', required: false })
  @ApiQuery({ name: 'grupo', required: false, description: 'CADASTRO | DADOS | STATUS | PAGAMENTO | OUTROS' })
  @ApiQuery({ name: 'busca', required: false, description: 'Nome, e-mail ou telefone do passageiro' })
  @ApiQuery({ name: 'de', required: false, description: 'ISO 8601 — padrão: 7 dias atrás' })
  @ApiQuery({ name: 'ate', required: false, description: 'ISO 8601 — padrão: agora (janela máx. 366 dias)' })
  async listActivities(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('passageiroId') passageiroId?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 25,
    @Query('grupo') grupo?: string,
    @Query('busca') busca?: string,
    @Query('de') de?: string,
    @Query('ate') ate?: string,
  ) {
    const scope = resolveTenantScopeOrNull(user, tenantId); // item 3 §10: fail-CLOSED
    const result = await this.passService.listActivities(scope, {
      alvoId: passageiroId || undefined,
      grupo: (grupo || undefined) as GrupoAtividadePassageiro | undefined,
      busca: busca?.slice(0, 100) || undefined,
      de: dataDaQuery(de),
      ate: dataDaQuery(ate),
      page: +page,
      limit: +limit,
    });
    return { success: true, ...result };
  }

  @Get(':id')
  @Roles(...PASSAGEIRO_ROLES)
  @ApiOperation({ summary: 'Buscar passageiro por ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.passService.findOne(id, user);
    return { success: true, data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Cadastrar passageiro' })
  async create(@Body() dto: CreatePassageiroDto, @CurrentUser() user: RequestingUser) {
    const data = await this.passService.create(dto, user);
    return { success: true, message: 'Passageiro cadastrado com sucesso', data };
  }

  // Gera (ou redefine) o login do app com senha temporária — troca obrigatória
  // no próximo acesso. A senha só aparece nesta resposta (e no e-mail, se ativo).
  @Post(':id/acesso-app')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Gerar login e senha temporária do app para o passageiro' })
  async gerarAcessoApp(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.passService.gerarAcessoApp(id, user);
    return { success: true, message: 'Acesso ao app gerado', data };
  }

  @Patch(':id')
  @Roles(...PASSAGEIRO_ROLES)
  @ApiOperation({ summary: 'Atualizar passageiro' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePassageiroDto, @CurrentUser() user: RequestingUser) {
    const data = await this.passService.update(id, dto, user);
    return { success: true, message: 'Passageiro atualizado', data };
  }

  @Patch(':id/activate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Ativar passageiro' })
  async activate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.passService.activate(id, user);
    return { success: true, message: 'Passageiro ativado', data };
  }

  @Patch(':id/block')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Bloquear passageiro' })
  async block(@Param('id', ParseUUIDPipe) id: string, @Body() body: { reason: string }, @CurrentUser() user: RequestingUser) {
    const data = await this.passService.block(id, body.reason, user);
    return { success: true, message: 'Passageiro bloqueado', data };
  }

  @Delete(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remover passageiro (soft delete)' })
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser, @Req() req: Request) {
    await this.passService.softDelete(id, user, req.ip);
    return { success: true, message: 'Passageiro removido' };
  }
}
