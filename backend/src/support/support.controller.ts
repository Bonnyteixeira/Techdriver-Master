import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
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
import { TicketStatus, TicketPriority, TicketCategory, TicketTipo, IncidentStage } from './entities/support-ticket.entity';

@ApiTags('Support')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('support')
export class SupportController {
  constructor(private readonly svc: SupportService) {}

  @Get('tickets')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Listar tickets de suporte' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: TicketStatus })
  @ApiQuery({ name: 'priority', required: false, enum: TicketPriority })
  @ApiQuery({ name: 'category', required: false, enum: TicketCategory })
  @ApiQuery({ name: 'tipo', required: false, enum: TicketTipo })
  async findAll(
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: TicketStatus,
    @Query('priority') priority?: TicketPriority,
    @Query('category') category?: TicketCategory,
    @Query('tipo') tipo?: TicketTipo,
  ) {
    const data = await this.svc.findAll({ tenantId, status, priority, category, tipo });
    return { success: true, data };
  }

  @Get('tickets/stats')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN)
  @ApiOperation({ summary: 'Estatísticas dos tickets' })
  async stats(@Query('tenantId') tenantId?: string) {
    const data = await this.svc.getStats(tenantId);
    return { success: true, data };
  }

  @Get('tickets/:id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE)
  @ApiOperation({ summary: 'Detalhes do ticket' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.svc.findOne(id);
    return { success: true, data };
  }

  @Get('tickets/:id/messages')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE)
  @ApiOperation({ summary: 'Mensagens do ticket' })
  async messages(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('internal') internal?: string,
    @CurrentUser('role') role?: string,
  ) {
    const includeInternal = internal === 'true' && [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN].includes(role as Role);
    const data = await this.svc.getMessages(id, includeInternal);
    return { success: true, data };
  }

  @Post('tickets')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE)
  @ApiOperation({ summary: 'Abrir ticket de suporte' })
  async create(@Body() dto: CreateTicketDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.create(dto, userId);
    return { success: true, message: 'Ticket aberto com sucesso', data };
  }

  @Post('tickets/:id/messages')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE)
  @ApiOperation({ summary: 'Adicionar mensagem ao ticket' })
  async addMessage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddTicketMessageDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('name') userName: string,
  ) {
    const data = await this.svc.addMessage(id, dto, userId, userName ?? userId);
    return { success: true, data };
  }

  @Patch('tickets/:id/assign')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN)
  @ApiOperation({ summary: 'Atribuir ticket a atendente' })
  async assign(@Param('id', ParseUUIDPipe) id: string, @Body('assignedTo') assignedTo: string, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.assign(id, assignedTo, userId);
    return { success: true, data };
  }

  @Patch('tickets/:id/resolve')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN)
  @ApiOperation({ summary: 'Resolver ticket' })
  async resolve(@Param('id', ParseUUIDPipe) id: string, @Body('resolutionNotes') notes: string, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.resolve(id, notes, userId);
    return { success: true, message: 'Ticket resolvido', data };
  }

  @Patch('tickets/:id/close')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN)
  @ApiOperation({ summary: 'Fechar ticket' })
  async close(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.close(id, userId);
    return { success: true, message: 'Ticket fechado', data };
  }

  @Patch('tickets/:id/reopen')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE)
  @ApiOperation({ summary: 'Reabrir ticket' })
  async reopen(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.reopen(id, userId);
    return { success: true, message: 'Ticket reaberto', data };
  }

  @Patch('tickets/:id/rate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE)
  @ApiOperation({ summary: 'Avaliar atendimento do ticket (satisfação)' })
  async rate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('rating') rating: number,
    @Body('comment') comment?: string,
    @CurrentUser('sub') userId?: string,
  ) {
    const data = await this.svc.rate(id, rating, comment, userId);
    return { success: true, message: 'Avaliação registrada', data };
  }

  @Patch('tickets/:id/incident-stage')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Atualizar etapa do fluxo de incidente' })
  async updateIncidentStage(@Param('id', ParseUUIDPipe) id: string, @Body('stage') stage: IncidentStage, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.updateIncidentStage(id, stage, userId);
    return { success: true, message: 'Etapa atualizada', data };
  }

  // ─── Categorias de Reclamação (tela "Fazer uma Reclamação", app motorista) ─
  @Get('complaint-categories')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Listar categorias de reclamação' })
  async listComplaintCategories(@Query('tenantId') tenantId?: string) {
    const data = await this.svc.listComplaintCategoriesAdmin(tenantId);
    return { success: true, data };
  }

  @Post('complaint-categories')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Criar categoria de reclamação' })
  async createComplaintCategory(@Body() dto: CreateComplaintCategoryDto, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.createComplaintCategory(tenantId ?? null, dto);
    return { success: true, message: 'Categoria criada', data };
  }

  @Patch('complaint-categories/:id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Editar/ativar/desativar categoria de reclamação' })
  async updateComplaintCategory(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateComplaintCategoryDto) {
    const data = await this.svc.updateComplaintCategory(id, dto);
    return { success: true, message: 'Categoria atualizada', data };
  }

  @Delete('complaint-categories/:id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Remover categoria de reclamação' })
  async removeComplaintCategory(@Param('id', ParseUUIDPipe) id: string) {
    await this.svc.removeComplaintCategory(id);
    return { success: true, message: 'Categoria removida' };
  }

  // ─── Categorias de Objeto Perdido (tela "Objetos Perdidos", app passageiro) ─
  @Get('lost-item-categories')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Listar categorias de objeto perdido' })
  async listLostItemCategories(@Query('tenantId') tenantId?: string) {
    const data = await this.svc.listLostItemCategoriesAdmin(tenantId);
    return { success: true, data };
  }

  @Post('lost-item-categories')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Criar categoria de objeto perdido' })
  async createLostItemCategory(@Body() dto: CreateLostItemCategoryDto, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.createLostItemCategory(tenantId ?? null, dto);
    return { success: true, message: 'Categoria criada', data };
  }

  @Patch('lost-item-categories/:id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Editar/ativar/desativar categoria de objeto perdido' })
  async updateLostItemCategory(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLostItemCategoryDto) {
    const data = await this.svc.updateLostItemCategory(id, dto);
    return { success: true, message: 'Categoria atualizada', data };
  }

  @Delete('lost-item-categories/:id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Remover categoria de objeto perdido' })
  async removeLostItemCategory(@Param('id', ParseUUIDPipe) id: string) {
    await this.svc.removeLostItemCategory(id);
    return { success: true, message: 'Categoria removida' };
  }
}
