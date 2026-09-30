import { ContextoRlsDaRota } from '../common/rls/rls.interceptor';
import { Controller, Get, Post, Patch, Delete, Body, Param, Query, Res, UseGuards, ParseUUIDPipe, NotFoundException } from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { NotificationCampaignsService, RequestingUser } from './notification-campaigns.service';
import { CreateNotificationTemplateDto } from './dto/notification-template.dto';
import { CreateNotificationSegmentDto } from './dto/notification-segment.dto';
import { CreateNotificationCampaignDto, UpdateNotificationCampaignDto, AudienciaPreviewDto } from './dto/notification-campaign.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Public } from '../auth/decorators/public.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScopeOrNull } from '../common/utils/tenant-scope.util';

// Disparo de campanhas push/notificação para a base de usuários — nunca DRIVER/PASSENGER
// (vetor de abuso/spam se aberto), só quem administra a operação do tenant ou a Matriz.
//
// Fechamento pra produção (2026-09-22) — SUPPORT_ADMIN removido: seu escopo
// é exportação/anonimização de dados pessoais (LGPD) em nível de rede, não
// disparo de campanha de notificação/push pra base de usuários — dar
// permissão de escrita aqui era escopo além da função (e um vetor de
// spam/abuso desnecessário caso a conta seja comprometida).
const NOTIF_CAMPAIGN_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];

@ApiTags('Central de Notificações')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...NOTIF_CAMPAIGN_ROLES)
@RequireModule('central-notificacoes')
@Controller('notification-campaigns')
export class NotificationCampaignsController {
  constructor(private readonly svc: NotificationCampaignsService) {}

  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | null {
    // RBAC Closure Audit (item 3 §10): helper único fail-CLOSED — papel de
    // franquia sem tenant vinculado agora recebe 403 em vez de "escopo de rede".
    return resolveTenantScopeOrNull(user, tenantIdParam);
  }

  /* ─── Modelos ─────────────────────────────────────────────────────────── */

  @Get('templates')
  @ApiQuery({ name: 'tenantId', required: false })
  async listTemplates(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listTemplates(this.resolveScope(user, tenantId) ?? undefined);
    return { success: true, data };
  }

  @Post('templates')
  @ApiQuery({ name: 'tenantId', required: false })
  async createTemplate(
    @Body() dto: CreateNotificationTemplateDto,
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createTemplate(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Modelo criado com sucesso', data };
  }

  @Delete('templates/:id')
  async removeTemplate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeTemplate(id, user);
    return { success: true, message: 'Modelo removido' };
  }

  /* ─── Segmentações ────────────────────────────────────────────────────── */

  @Get('segments')
  @ApiQuery({ name: 'tenantId', required: false })
  async listSegments(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listSegments(this.resolveScope(user, tenantId) ?? undefined);
    return { success: true, data };
  }

  @Post('segments')
  @ApiQuery({ name: 'tenantId', required: false })
  async createSegment(
    @Body() dto: CreateNotificationSegmentDto,
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createSegment(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Segmentação criada com sucesso', data };
  }

  @Delete('segments/:id')
  async removeSegment(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeSegment(id, user);
    return { success: true, message: 'Segmentação removida' };
  }

  /* ─── Audiência (prévia) ──────────────────────────────────────────────── */

  @Post('audiencia/preview')
  @ApiQuery({ name: 'tenantId', required: false })
  async previewAudiencia(
    @Body() dto: AudienciaPreviewDto,
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.previewAudiencia(this.resolveScope(user, tenantId), dto);
    return { success: true, data };
  }

  /* ─── Campanhas (envio/agendamento/histórico) ────────────────────────── */

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  async listCampaigns(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listCampaigns(this.resolveScope(user, tenantId) ?? undefined);
    return { success: true, data };
  }

  // AUDITORIA ENTERPRISE (achado real): sem limite dedicado, só o default
  // global (300/min por IP/usuário — pensado pra tráfego de leitura comum)
  // se aplicava aqui. Cada chamada pode disparar push real pra toda a base
  // de destinatários do tenant — o raio de estrago de um abuso é muito maior
  // que um CRUD comum. Mesmo padrão já usado em POST /corridas por razão
  // análoga (endpoint de alto impacto por chamada).
  @Post()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiQuery({ name: 'tenantId', required: false })
  async createCampaign(
    @Body() dto: CreateNotificationCampaignDto,
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createCampaign(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: dto.tipoEnvio === 'AGORA' ? 'Notificação enviada' : 'Notificação agendada', data };
  }

  @Patch(':id')
  async updateCampaign(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateNotificationCampaignDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateCampaign(id, dto, user);
    return { success: true, message: 'Agendamento atualizado', data };
  }

  @Post(':id/cancelar')
  async cancelarCampaign(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.cancelarCampaign(id, user);
    return { success: true, message: 'Agendamento cancelado', data };
  }

  // Mesmo raio de estrago de createCampaign — também dispara push real.
  @Post(':id/reenviar')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async reenviarCampaign(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.reenviarCampaign(id, user);
    return { success: true, message: 'Notificação reenviada', data };
  }

  // Rota pública de propósito: os servidores do FCM/Google buscam essa URL sem
  // nenhum header de autenticação pra montar a notificação com imagem no
  // celular — não dá pra exigir JWT aqui. UUID como identificador (não
  // enumerável) e só a imagem em si é exposta, nada de dados da campanha. Ver
  // dispatch()/imagemUrlPublica() em notification-campaigns.service.ts.
  @Get(':id/imagem')
  @ContextoRlsDaRota('rede', 'imagem da campanha buscada pelo FCM sem autenticação, pelo UUID')
  @Public()
  @Roles()
  async getImagem(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const imagem = await this.svc.getImagemBytes(id);
    if (!imagem) throw new NotFoundException('Imagem não encontrada');
    res.set('Content-Type', imagem.mime);
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(imagem.buffer);
  }
}
