import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query,
  UseGuards, ParseUUIDPipe, HttpCode, Ip, BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { MessagingService, Requester, PeriodoDashboard } from './messaging.service';
import { MessagingGateway } from './messaging.gateway';
import {
  CreateDirectConversationDto, CreateGroupDto, CreateSupportConversationDto,
  SendMessageDto, AddMemberDto, UpdateGroupDto,
  AtualizarConfiguracaoComunicacaoDto, BuscarMensagensQueryDto,
} from './dto/messaging.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { AllowAnyAuthenticated } from '../common/decorators/allow-any-authenticated.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, CENTRAL_COMUNICACAO_ROLES, Role } from '../roles/roles.enum';
import { assertValidTenantIdParam } from '../common/utils/tenant-scope.util';

type JwtUser = { sub: string; role: Role | string; tenantId?: string | null };

function toRequester(user: JwtUser, ip?: string): Requester {
  return { sub: user.sub, role: user.role, tenantId: user.tenantId, ip };
}

// Auditoria Central de Comunicação (2026-09) — achado ALTO: nenhum controller
// deste módulo tinha `@Roles()` nem `@RequireModule()`. Qualquer papel
// autenticado (DRIVER/PASSENGER incluídos) conseguia criar conversas/grupos e
// falar com qualquer funcionário via chamada direta à API, e o toggle
// "Central de Comunicação" do wizard de franquia não bloqueava nada no
// backend (só escondia o link na Sidebar). `conversations/support` é o único
// endpoint deixado aberto a qualquer autenticado — é o canal de
// motorista/passageiro abrindo um ticket com a franqueadora, não o chat
// corporativo (`createSupportConversation` ainda não tem consumidor no
// Painel Master; existe pra um fluxo futuro de app).
// GATE (2026-09) — achado real na PRÓPRIA correção: `@Roles()` em nível de
// CLASSE é herdado por `Reflector.getAllAndOverride` em TODO handler que não
// declare o seu próprio — incluindo `createSupport`, que precisa ficar aberto
// a qualquer autenticado via `@AllowAnyAuthenticated()`. `RolesGuard` só
// considera `@AllowAnyAuthenticated()` quando NÃO existe `@Roles()` em
// handler NEM em classe (ver roles.guard.ts) — com `@Roles()` na classe, o
// escape hatch do método vira letra morta. Mesmo padrão que
// comunicados.controller.ts já usava: `@Roles()` repetido por método, nunca
// na classe, sempre que o controller tiver pelo menos uma rota aberta.
@ApiTags('Messaging')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('central-comunicacao')
@Controller('messaging')
export class MessagingController {
  constructor(
    private readonly svc: MessagingService,
    private readonly gateway: MessagingGateway,
  ) {}

  // ─── Contatos ────────────────────────────────────────────────────────────

  @Get('contacts')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @ApiOperation({ summary: 'Lista de contatos elegíveis (staff — nunca DRIVER/PASSENGER/CONTADOR)' })
  async contacts() {
    return { success: true, data: await this.svc.getContacts() };
  }

  // ─── Dashboard ───────────────────────────────────────────────────────────

  @Get('dashboard')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @ApiOperation({ summary: 'Indicadores reais (agregação SQL, nunca amostra de conversas/mensagens recentes)' })
  @ApiQuery({ name: 'periodo', required: false, enum: ['Hoje', '7 Dias', '30 Dias', '90 Dias', '12 Meses'] })
  async dashboard(@CurrentUser() user: JwtUser, @Query('periodo') periodo?: PeriodoDashboard, @Ip() ip?: string) {
    return { success: true, data: await this.svc.dashboard(toRequester(user, ip), periodo) };
  }

  // ─── Histórico / Arquivos (busca paginada real) ─────────────────────────

  @Get('messages/search')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @ApiOperation({ summary: 'Busca paginada entre todas as minhas conversas (Histórico / Arquivos Compartilhados)' })
  async searchMessages(@CurrentUser() user: JwtUser, @Query() query: BuscarMensagensQueryDto, @Ip() ip?: string) {
    return { success: true, ...(await this.svc.buscarMensagens(toRequester(user, ip), query)) };
  }

  // ─── Configuração ────────────────────────────────────────────────────────

  @Get('configuracao')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Configuração da Central de Comunicação da operação' })
  async getConfiguracao(@CurrentUser() user: JwtUser, @Query('tenantId') tenantId?: string) {
    const alvo = ADMIN_ROLES.includes(user.role as Role) ? tenantId : user.tenantId;
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(tenantId);
    if (!alvo) return { success: true, data: null };
    return { success: true, data: await this.svc.getConfiguracao(alvo) };
  }

  @Patch('configuracao')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Atualiza a configuração da Central de Comunicação' })
  async atualizarConfiguracao(
    @CurrentUser() user: JwtUser,
    @Body() dto: AtualizarConfiguracaoComunicacaoDto,
    @Query('tenantId') tenantId?: string,
    @Ip() ip?: string,
  ) {
    const isAdmin = ADMIN_ROLES.includes(user.role as Role);
    if (isAdmin) assertValidTenantIdParam(tenantId);
    const alvo = isAdmin ? tenantId : user.tenantId;
    if (!alvo) throw new BadRequestException('Informe a franquia (tenantId).');
    const data = await this.svc.atualizarConfiguracao(alvo, dto, toRequester(user, ip));
    return { success: true, message: 'Configurações salvas', data };
  }

  // ─── Conversations ──────────────────────────────────────────────────────

  @Get('conversations')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @ApiOperation({ summary: 'Minhas conversas (ordenadas por última mensagem)' })
  async myConversations(@CurrentUser('sub') userId: string) {
    return { success: true, data: await this.svc.getMyConversations(userId) };
  }

  @Get('conversations/unread')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @ApiOperation({ summary: 'Total de mensagens não lidas' })
  async totalUnread(@CurrentUser('sub') userId: string) {
    const count = await this.svc.getTotalUnread(userId);
    return { success: true, data: { count } };
  }

  @Post('conversations/direct')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @ApiOperation({ summary: 'Iniciar ou retornar conversa direta com um usuário' })
  async createDirect(@CurrentUser() user: JwtUser, @Body() dto: CreateDirectConversationDto, @Ip() ip?: string) {
    const data = await this.svc.getOrCreateDirect(user.sub, dto.targetUserId, toRequester(user, ip));
    return { success: true, data };
  }

  @Post('conversations/group')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @ApiOperation({ summary: 'Criar grupo de conversa' })
  async createGroup(@CurrentUser() user: JwtUser, @Body() dto: CreateGroupDto, @Ip() ip?: string) {
    const data = await this.svc.createGroup(user.sub, user.tenantId ?? null, dto, toRequester(user, ip));
    return { success: true, data };
  }

  @Post('conversations/support')
  @AllowAnyAuthenticated()
  @ApiOperation({ summary: 'Abrir conversa de suporte com a franqueadora (qualquer papel autenticado)' })
  async createSupport(
    @CurrentUser('sub') userId: string,
    @CurrentUser('tenantId') tenantId: string,
    @Body() dto: CreateSupportConversationDto,
  ) {
    const data = await this.svc.createSupportConversation(userId, tenantId, dto.subject);
    return { success: true, data };
  }

  @Get('conversations/:id')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @ApiOperation({ summary: 'Detalhes da conversa e membros' })
  async getConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ) {
    const data = await this.svc.getConversationDetails(id, userId);
    return { success: true, data };
  }

  @Patch('conversations/:id')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @ApiOperation({ summary: 'Atualizar nome/descrição/foto/permissão do grupo (somente ADMIN)' })
  async updateGroup(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
    @Body() dto: UpdateGroupDto,
  ) {
    const data = await this.svc.updateGroup(id, userId, dto);
    return { success: true, data };
  }

  @Post('conversations/:id/members')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @ApiOperation({ summary: 'Adicionar membro ao grupo' })
  async addMember(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
    @Body() dto: AddMemberDto,
  ) {
    await this.svc.addMember(id, userId, dto.userId);
    return { success: true, message: 'Membro adicionado' };
  }

  @Delete('conversations/:id/members/:memberId')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @HttpCode(200)
  @ApiOperation({ summary: 'Remover membro do grupo (ou sair)' })
  async removeMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @CurrentUser('sub') userId: string,
  ) {
    await this.svc.removeMember(id, userId, memberId);
    return { success: true, message: 'Membro removido' };
  }

  // ─── Messages ──────────────────────────────────────────────────────────

  @Get('conversations/:id/messages')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @ApiOperation({ summary: 'Mensagens de uma conversa (paginado, mais recentes primeiro)' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getMessages(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ) {
    return { success: true, ...(await this.svc.getMessages(id, userId, +page, +limit)) };
  }

  @Post('conversations/:id/messages')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @ApiOperation({ summary: 'Enviar mensagem' })
  async sendMessage(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtUser,
    @Body() dto: SendMessageDto,
    @Ip() ip?: string,
  ) {
    const data = await this.svc.sendMessage(id, user.sub, dto, toRequester(user, ip));
    // Garante entrega em tempo real também para quem enviou via REST (upload
    // de arquivo/imagem/áudio usa REST; texto puro normalmente usa o socket).
    this.gateway.broadcastMessage(id, data);
    return { success: true, data };
  }

  @Patch('messages/:msgId')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @ApiOperation({ summary: 'Editar mensagem (somente autor)' })
  async editMessage(
    @Param('msgId', ParseUUIDPipe) msgId: string,
    @CurrentUser() user: JwtUser,
    @Body('content') content: string,
    @Ip() ip?: string,
  ) {
    const data = await this.svc.editMessage(msgId, user.sub, content, toRequester(user, ip));
    return { success: true, data };
  }

  @Delete('messages/:msgId')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @HttpCode(200)
  @ApiOperation({ summary: 'Apagar mensagem (somente autor)' })
  async deleteMessage(
    @Param('msgId', ParseUUIDPipe) msgId: string,
    @CurrentUser() user: JwtUser,
    @Ip() ip?: string,
  ) {
    await this.svc.deleteMessage(msgId, user.sub, toRequester(user, ip));
    return { success: true };
  }

  @Post('conversations/:id/read')
  @Roles(...CENTRAL_COMUNICACAO_ROLES)
  @HttpCode(200)
  @ApiOperation({ summary: 'Marcar conversa como lida' })
  async markRead(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ) {
    await this.svc.markRead(id, userId);
    return { success: true };
  }
}
