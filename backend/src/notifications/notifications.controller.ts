import { BadRequestException, Body, Controller, Get, Post, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { FcmService } from './fcm.service';
import { ConfigureFcmDto } from './dto/configure-fcm.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

@ApiTags('Notifications')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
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
}
