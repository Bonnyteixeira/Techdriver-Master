import { BadRequestException, Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { SupportService } from './support.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { AddTicketMessageDto } from './dto/add-message.dto';
import { CreateComplaintCategoryDto, UpdateComplaintCategoryDto } from './dto/complaint-category.dto';
import { CreateLostItemCategoryDto, UpdateLostItemCategoryDto } from './dto/lost-item-category.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScopeOrNull, ScopedRequester } from '../common/utils/tenant-scope.util';
import { TicketStatus, TicketPriority, TicketCategory, TicketTipo, IncidentStage } from './entities/support-ticket.entity';

export interface RequestingUser extends ScopedRequester {
  sub: string;
  role: Role;
  tenantId?: string | null;
  name?: string;
  email?: string;
}

@ApiTags('Support')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('support')
export class SupportController {
  constructor(private readonly svc: SupportService) {}

  // RBAC Closure Audit — mesma resolução fail-closed usada em dispatch/
  // notification-campaigns: papel Matriz (ADMIN_ROLES, aqui inclui
  // SUPPORT_ADMIN) escolhe o tenant via ?tenantId= ou vê a rede inteira;
  // papel de franquia (TENANT_ADMIN/MANAGER/FRANCHISEE) é sempre travado no
  // próprio tenant do JWT — o parâmetro da query é ignorado.
  private resolveScope(user: ScopedRequester, tenantIdParam?: string): string | null {
    return resolveTenantScopeOrNull(user, tenantIdParam);
  }

  // Gate Final Enterprise Gold — achado real de fuzzing HTTP: um valor de
  // query string fora do enum (ex.: ?category=' OR '1'='1) ia direto pro
  // WHERE de uma coluna `enum` do Postgres sem nenhuma validação antes —
  // não é SQL injection (TypeORM já parametriza), mas o Postgres rejeita
  // valor de enum inválido com um erro não tratado, virando 500 em vez de
  // 400. Mesma classe de bug do achado de tenantId não-UUID em outros
  // módulos (ver tenant-scope.util.ts) — aqui pra colunas enum.
  private validarEnumOpcional<T extends string>(valor: string | undefined, enumObj: Record<string, T>, nome: string): T | undefined {
    if (valor === undefined) return undefined;
    if (!Object.values(enumObj).includes(valor as T)) {
      throw new BadRequestException(`${nome} inválido: "${valor}".`);
    }
    return valor as T;
  }

  @Get('tickets')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Listar tickets de suporte' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: TicketStatus })
  @ApiQuery({ name: 'priority', required: false, enum: TicketPriority })
  @ApiQuery({ name: 'category', required: false, enum: TicketCategory })
  @ApiQuery({ name: 'tipo', required: false, enum: TicketTipo })
  async findAll(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('category') category?: string,
    @Query('tipo') tipo?: string,
  ) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.findAll({
      tenantId: scope ?? undefined,
      status: this.validarEnumOpcional(status, TicketStatus, 'status'),
      priority: this.validarEnumOpcional(priority, TicketPriority, 'priority'),
      category: this.validarEnumOpcional(category, TicketCategory, 'category'),
      tipo: this.validarEnumOpcional(tipo, TicketTipo, 'tipo'),
    });
    return { success: true, data };
  }

  @Get('tickets/stats')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN)
  @ApiOperation({ summary: 'Estatísticas dos tickets' })
  async stats(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const data = await this.svc.getStats(scope ?? undefined);
    return { success: true, data };
  }

  @Get('tickets/:id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE)
  @ApiOperation({ summary: 'Detalhes do ticket' })
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.findOneForRequester(id, user);
    return { success: true, data };
  }

  @Get('tickets/:id/messages')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE)
  @ApiOperation({ summary: 'Mensagens do ticket' })
  async messages(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('internal') internal: string | undefined,
    @CurrentUser() user: RequestingUser,
  ) {
    const includeInternal = internal === 'true' && [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN].includes(user.role);
    const data = await this.svc.getMessages(id, includeInternal, user);
    return { success: true, data };
  }

  @Post('tickets')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE)
  @ApiOperation({ summary: 'Abrir ticket de suporte' })
  @ApiQuery({ name: 'tenantId', required: false, description: 'Obrigatório para papéis Matriz — papel de franquia usa sempre o próprio tenant.' })
  async create(@Body() dto: CreateTicketDto, @CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    if (!scope) throw new BadRequestException('Informe o tenantId (franquia) para abrir o ticket.');
    const data = await this.svc.create(dto, user.sub, scope);
    return { success: true, message: 'Ticket aberto com sucesso', data };
  }

  @Post('tickets/:id/messages')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE)
  @ApiOperation({ summary: 'Adicionar mensagem ao ticket' })
  async addMessage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddTicketMessageDto,
    @CurrentUser() user: RequestingUser,
  ) {
    const data = await this.svc.addMessage(id, dto, user.sub, user.name ?? user.sub, user);
    return { success: true, data };
  }

  @Patch('tickets/:id/assign')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN)
  @ApiOperation({ summary: 'Atribuir ticket a atendente' })
  async assign(@Param('id', ParseUUIDPipe) id: string, @Body('assignedTo') assignedTo: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.assign(id, assignedTo, user);
    return { success: true, data };
  }

  @Patch('tickets/:id/resolve')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN)
  @ApiOperation({ summary: 'Resolver ticket' })
  async resolve(@Param('id', ParseUUIDPipe) id: string, @Body('resolutionNotes') notes: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.resolve(id, notes, user);
    return { success: true, message: 'Ticket resolvido', data };
  }

  @Patch('tickets/:id/close')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN)
  @ApiOperation({ summary: 'Fechar ticket' })
  async close(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.close(id, user);
    return { success: true, message: 'Ticket fechado', data };
  }

  @Patch('tickets/:id/reopen')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE)
  @ApiOperation({ summary: 'Reabrir ticket' })
  async reopen(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.reopen(id, user);
    return { success: true, message: 'Ticket reaberto', data };
  }

  @Patch('tickets/:id/rate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE)
  @ApiOperation({ summary: 'Avaliar atendimento do ticket (satisfação)' })
  async rate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('rating') rating: number,
    @Body('comment') comment: string | undefined,
    @CurrentUser() user: RequestingUser,
  ) {
    const data = await this.svc.rate(id, rating, comment, user);
    return { success: true, message: 'Avaliação registrada', data };
  }

  @Patch('tickets/:id/incident-stage')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Atualizar etapa do fluxo de incidente' })
  async updateIncidentStage(@Param('id', ParseUUIDPipe) id: string, @Body('stage') stage: IncidentStage, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateIncidentStage(id, stage, user);
    return { success: true, message: 'Etapa atualizada', data };
  }

  // ─── Categorias de Reclamação (tela "Fazer uma Reclamação", app motorista) ─
  @Get('complaint-categories')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Listar categorias de reclamação' })
  async listComplaintCategories(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listComplaintCategoriesAdmin(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Post('complaint-categories')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Criar categoria de reclamação' })
  async createComplaintCategory(@Body() dto: CreateComplaintCategoryDto, @CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.createComplaintCategory(this.resolveScope(user, tenantId), dto);
    return { success: true, message: 'Categoria criada', data };
  }

  @Patch('complaint-categories/:id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Editar/ativar/desativar categoria de reclamação' })
  async updateComplaintCategory(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateComplaintCategoryDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateComplaintCategory(id, dto, user);
    return { success: true, message: 'Categoria atualizada', data };
  }

  @Delete('complaint-categories/:id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Remover categoria de reclamação' })
  async removeComplaintCategory(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeComplaintCategory(id, user);
    return { success: true, message: 'Categoria removida' };
  }

  // ─── Categorias de Objeto Perdido (tela "Objetos Perdidos", app passageiro) ─
  @Get('lost-item-categories')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Listar categorias de objeto perdido' })
  async listLostItemCategories(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listLostItemCategoriesAdmin(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Post('lost-item-categories')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Criar categoria de objeto perdido' })
  async createLostItemCategory(@Body() dto: CreateLostItemCategoryDto, @CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.createLostItemCategory(this.resolveScope(user, tenantId), dto);
    return { success: true, message: 'Categoria criada', data };
  }

  @Patch('lost-item-categories/:id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Editar/ativar/desativar categoria de objeto perdido' })
  async updateLostItemCategory(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLostItemCategoryDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateLostItemCategory(id, dto, user);
    return { success: true, message: 'Categoria atualizada', data };
  }

  @Delete('lost-item-categories/:id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Remover categoria de objeto perdido' })
  async removeLostItemCategory(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeLostItemCategory(id, user);
    return { success: true, message: 'Categoria removida' };
  }
}
