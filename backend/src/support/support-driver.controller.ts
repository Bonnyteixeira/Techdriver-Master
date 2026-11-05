import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { SupportService } from './support.service';
import { ListLostItemsQueryDto } from './dto/list-lost-items-query.dto';
import { SupportChatMessageDto } from './dto/support-chat-message.dto';
import { Throttle } from '@nestjs/throttler';
import { CreateComplaintDto, AddComplaintMessageDto } from './dto/create-complaint.dto';
import { RespondLostItemDto } from './dto/respond-lost-item.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// "Fazer uma Reclamação" — app motorista. Self-service sobre o motor de
// tickets já existente (support_tickets) — ver support.service.ts pra
// documentação completa da reutilização. Nunca aceita tenantId/motoristaId
// do corpo da requisição, sempre resolvido pelo JWT.
@ApiTags('Reclamações — App Motorista')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.DRIVER)
@Controller('motoristas/me')
export class SupportDriverController {
  constructor(private readonly svc: SupportService) {}

  @Get('complaint-categories')
  @ApiOperation({ summary: 'Categorias de reclamação disponíveis (rede + próprio tenant)' })
  async categories(@CurrentUser('sub') userId: string) {
    const data = await this.svc.listComplaintCategoriesForDriver(userId);
    return { success: true, data };
  }

  @Get('complaints')
  @ApiOperation({ summary: 'Minhas reclamações' })
  async myComplaints(@CurrentUser('sub') userId: string) {
    const data = await this.svc.listMyComplaints(userId);
    return { success: true, data };
  }

  @Post('complaints')
  @ApiOperation({ summary: 'Registrar uma reclamação — gera protocolo único e notifica a Central' })
  async create(@Body() dto: CreateComplaintDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.createComplaintSelf(userId, dto);
    return { success: true, message: `Reclamação registrada — protocolo ${data.protocolo}`, data };
  }

  @Get('complaints/:id')
  @ApiOperation({ summary: 'Detalhe da reclamação — inclui timeline de mensagens (nunca internas)' })
  async detail(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const data = await this.svc.getMyComplaint(userId, id);
    return { success: true, data };
  }

  @Post('complaints/:id/messages')
  @ApiOperation({ summary: 'Complementar informações — só enquanto a reclamação não está encerrada' })
  async addMessage(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddComplaintMessageDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.addMyComplaintMessage(userId, id, dto);
    return { success: true, data };
  }

  // ─── Objetos Perdidos (notificação quando um passageiro registra um objeto
  // esquecido numa corrida deste motorista) ─────────────────────────────────
  @Get('lost-items')
  @ApiOperation({ summary: 'Protocolos de objeto perdido relacionados às próprias corridas' })
  async lostItems(@CurrentUser('sub') userId: string, @Query() q: ListLostItemsQueryDto) {
    // F7-09 — paginado; `data` continua sendo a lista (compatível com o app), página em `meta`.
    const { items, ...meta } = await this.svc.listLostItemsForDriver(userId, q.page, q.limit);
    return { success: true, data: items, meta };
  }

  @Get('lost-items/:id')
  @ApiOperation({ summary: 'Detalhe do protocolo de objeto perdido — inclui timeline de mensagens' })
  async lostItemDetail(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const data = await this.svc.getLostItemForDriver(userId, id);
    return { success: true, data };
  }

  @Patch('lost-items/:id/responder')
  @ApiOperation({ summary: 'Motorista responde se localizou o objeto perdido — só pode responder uma vez' })
  async respondLostItem(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RespondLostItemDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.respondLostItem(userId, id, dto.resposta);
    return { success: true, data };
  }

  @Post('lost-items/:id/messages')
  @ApiOperation({ summary: 'Complementar informações sobre o objeto perdido — só enquanto o protocolo não está encerrado' })
  async addLostItemMessage(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddComplaintMessageDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.addLostItemMessageForDriver(userId, id, dto);
    return { success: true, data };
  }

  // ─── COMP-F8-01 — chat com o suporte (central de ajuda) ─────────────────
  @Get('support-chat')
  @ApiOperation({ summary: 'Conversa aberta com o suporte (null se não houver) e mensagens' })
  async supportChat(@CurrentUser('sub') userId: string) {
    const data = await this.svc.getChatSuporte(userId, 'MOTORISTA');
    return { success: true, data };
  }

  @Post('support-chat/messages')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Envia mensagem ao suporte — abre a conversa se não houver uma aberta' })
  async supportChatMessage(@Body() dto: SupportChatMessageDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.enviarMensagemChat(userId, 'MOTORISTA', dto);
    return { success: true, data };
  }
}
