import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query,
  UseGuards, ParseUUIDPipe, HttpCode,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { MessagingService } from './messaging.service';
import { MessagingGateway } from './messaging.gateway';
import {
  CreateDirectConversationDto, CreateGroupDto, CreateSupportConversationDto,
  SendMessageDto, AddMemberDto, UpdateGroupDto,
} from './dto/messaging.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Messaging')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard)
@Controller('messaging')
export class MessagingController {
  constructor(
    private readonly svc: MessagingService,
    private readonly gateway: MessagingGateway,
  ) {}

  // ─── Conversations ──────────────────────────────────────────────────────

  @Get('conversations')
  @ApiOperation({ summary: 'Minhas conversas (ordenadas por última mensagem)' })
  async myConversations(@CurrentUser('sub') userId: string) {
    return { success: true, data: await this.svc.getMyConversations(userId) };
  }

  @Get('conversations/unread')
  @ApiOperation({ summary: 'Total de mensagens não lidas' })
  async totalUnread(@CurrentUser('sub') userId: string) {
    const count = await this.svc.getTotalUnread(userId);
    return { success: true, data: { count } };
  }

  @Post('conversations/direct')
  @ApiOperation({ summary: 'Iniciar ou retornar conversa direta com um usuário' })
  async createDirect(
    @CurrentUser('sub') userId: string,
    @Body() dto: CreateDirectConversationDto,
  ) {
    const data = await this.svc.getOrCreateDirect(userId, dto.targetUserId);
    return { success: true, data };
  }

  @Post('conversations/group')
  @ApiOperation({ summary: 'Criar grupo de conversa' })
  async createGroup(
    @CurrentUser('sub') userId: string,
    @CurrentUser('tenantId') tenantId: string,
    @Body() dto: CreateGroupDto,
  ) {
    const data = await this.svc.createGroup(userId, tenantId, dto);
    return { success: true, data };
  }

  @Post('conversations/support')
  @ApiOperation({ summary: 'Abrir conversa de suporte com a franqueadora' })
  async createSupport(
    @CurrentUser('sub') userId: string,
    @CurrentUser('tenantId') tenantId: string,
    @Body() dto: CreateSupportConversationDto,
  ) {
    const data = await this.svc.createSupportConversation(userId, tenantId, dto.subject);
    return { success: true, data };
  }

  @Get('conversations/:id')
  @ApiOperation({ summary: 'Detalhes da conversa e membros' })
  async getConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ) {
    const data = await this.svc.getConversationDetails(id, userId);
    return { success: true, data };
  }

  @Patch('conversations/:id')
  @ApiOperation({ summary: 'Atualizar nome/descrição do grupo (somente ADMIN)' })
  async updateGroup(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
    @Body() dto: UpdateGroupDto,
  ) {
    const data = await this.svc.updateGroup(id, userId, dto);
    return { success: true, data };
  }

  @Post('conversations/:id/members')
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
  @ApiOperation({ summary: 'Enviar mensagem' })
  async sendMessage(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
    @Body() dto: SendMessageDto,
  ) {
    const data = await this.svc.sendMessage(id, userId, dto);
    // Garante entrega em tempo real também para quem enviou via REST (upload
    // de arquivo/imagem/áudio usa REST; texto puro normalmente usa o socket).
    this.gateway.broadcastMessage(id, data);
    return { success: true, data };
  }

  @Patch('messages/:msgId')
  @ApiOperation({ summary: 'Editar mensagem (somente autor)' })
  async editMessage(
    @Param('msgId', ParseUUIDPipe) msgId: string,
    @CurrentUser('sub') userId: string,
    @Body('content') content: string,
  ) {
    const data = await this.svc.editMessage(msgId, userId, content);
    return { success: true, data };
  }

  @Delete('messages/:msgId')
  @HttpCode(200)
  @ApiOperation({ summary: 'Apagar mensagem (somente autor)' })
  async deleteMessage(
    @Param('msgId', ParseUUIDPipe) msgId: string,
    @CurrentUser('sub') userId: string,
  ) {
    await this.svc.deleteMessage(msgId, userId);
    return { success: true };
  }

  @Post('conversations/:id/read')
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
