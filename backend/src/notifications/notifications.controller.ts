import { BadRequestException, Body, Controller, Delete, Get, Post, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { FcmService } from './fcm.service';
import { ConfigureFcmDto } from './dto/configure-fcm.dto';
import { PushTokenDto } from './dto/push-token.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AllowAnyAuthenticated } from '../common/decorators/allow-any-authenticated.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

@ApiTags('Notifications')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
// RBAC Closure Audit (item 4/6 §10): a caixa de notificações é 100% self-service
// — todo método é escopado pelo @CurrentUser('sub') do próprio usuário. As três
// rotas de configuração de FCM/push abaixo sobrepõem com @Roles próprio.
@AllowAnyAuthenticated()
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly fcmService: FcmService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Listar notificações do usuário — GET /notifications' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @CurrentUser('sub') userId: string,
    @CurrentUser('tenantId') tenantId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 30,
  ) {
    const result = await this.notificationsService.findAll(userId, tenantId, +page, +limit);
    return { success: true, ...result };
  }

  // Registro do token nativo do dispositivo (Notifications.getDevicePushTokenAsync)
  // — fcm.service.ts.sendToToken/sendToMultiple usam esse valor pra entregar
  // push de verdade. DRIVER e PASSENGER: a tela de Notificações é compartilhada
  // entre os dois apps (mobile/src/modules/shared/notifications) e chama esta
  // mesma rota pros dois perfis — ver notifications.service.ts.registerPushToken.
  @Post('push-token')
  @Roles(Role.DRIVER, Role.PASSENGER)
  @ApiOperation({ summary: 'Registra/atualiza o token de push do dispositivo do usuário logado (motorista ou passageiro)' })
  async registerPushToken(@Body() dto: PushTokenDto, @CurrentUser('sub') userId: string) {
    await this.notificationsService.registerPushToken(userId, dto.fcmToken);
    return { success: true, message: 'Token de push registrado' };
  }

  @Post(':id/read')
  @ApiOperation({ summary: 'Marcar notificação como lida — POST /notifications/:id/read' })
  async markAsRead(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const data = await this.notificationsService.markAsRead(id, userId);
    return { success: true, message: 'Notificação marcada como lida', data };
  }

  @Post('read-all')
  @ApiOperation({ summary: 'Marcar todas as notificações como lidas' })
  async markAllAsRead(
    @CurrentUser('sub') userId: string,
    @CurrentUser('tenantId') tenantId: string,
  ) {
    await this.notificationsService.markAllAsRead(userId, tenantId);
    return { success: true, message: 'Todas as notificações marcadas como lidas' };
  }

  @Delete('read')
  @ApiOperation({ summary: 'Excluir notificações já lidas — DELETE /notifications/read' })
  async deleteRead(
    @CurrentUser('sub') userId: string,
    @CurrentUser('tenantId') tenantId: string,
  ) {
    const count = await this.notificationsService.deleteRead(userId, tenantId);
    return { success: true, message: `${count} notificação(ões) excluída(s)`, data: { count } };
  }

  // Precisa vir DEPOIS de 'read' acima — senão Express casaria 'read' como se
  // fosse um :id (mesmo achado real já documentado em corridas.controller.ts
  // pra rotas de um segmento vs. :id).
  @Delete(':id')
  @ApiOperation({ summary: 'Excluir uma notificação — DELETE /notifications/:id (segurar e excluir, igual apps modernos)' })
  async deleteOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    await this.notificationsService.deleteOne(id, userId);
    return { success: true, message: 'Notificação excluída' };
  }

  // Escopo sempre resolvido pelo próprio tenantId do chamador — nunca aceita
  // ?tenantId= de fora. MASTER_ADMIN/SUPER_ADMIN têm tenantId nulo no token → caem no
  // escopo global (Matriz, projeto usado pra notificar o ecossistema inteiro, editado
  // em Plataforma & Integrações); uma franquia sempre cai no seu próprio escopo
  // (editado em Central de Notificações) — são instâncias de Firebase Admin
  // independentes, ver FcmService. Isso é deliberado: cada um só vê/edita a própria
  // configuração de push, nunca a de outro tenant nem a da Matriz.
  @Get('fcm-status')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Status real da integração de push (Firebase Cloud Messaging) do escopo do chamador — nunca expõe credenciais' })
  async fcmStatus(@CurrentUser('tenantId') tenantId: string | null) {
    const [configured, projectId] = await Promise.all([
      this.fcmService.isConfigured(tenantId),
      this.fcmService.getProjectId(tenantId),
    ]);
    return { success: true, data: { configured, projectId } };
  }

  @Post('fcm-config')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Configura o FCM do escopo do chamador colando o JSON da conta de serviço do Firebase — grava em settings e reinicializa em runtime' })
  async fcmConfig(
    @Body() dto: ConfigureFcmDto,
    @CurrentUser('tenantId') tenantId: string | null,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: string,
  ) {
    let parsed: { project_id?: string; client_email?: string; private_key?: string };
    try {
      parsed = JSON.parse(dto.serviceAccountJson);
    } catch {
      throw new BadRequestException('JSON inválido — cole o conteúdo exato do arquivo baixado no console do Firebase.');
    }
    const { project_id, client_email, private_key } = parsed;
    if (!project_id || !client_email || !private_key) {
      throw new BadRequestException('O JSON precisa conter project_id, client_email e private_key.');
    }
    const configured = await this.fcmService.configureAndPersist(tenantId, project_id, client_email, private_key, userId, role);
    return {
      success: configured,
      message: configured ? 'FCM configurado com sucesso.' : 'Credenciais salvas, mas o Firebase Admin não inicializou — confira se o JSON é válido.',
      data: { configured, projectId: await this.fcmService.getProjectId(tenantId) },
    };
  }

  // Precisa vir DEPOIS de 'fcm-status' acima (mesmo achado real de ordering
  // já documentado nas rotas DELETE deste arquivo) — abre a tela de detalhe a
  // partir de um toque em push com o app frio, quando não há params de
  // navegação disponíveis (só o id do payload da notificação).
  @Get(':id')
  @ApiOperation({ summary: 'Buscar uma notificação por ID — GET /notifications/:id (abertura via push com app frio)' })
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const data = await this.notificationsService.findOne(id, userId);
    return { success: true, data };
  }
}
