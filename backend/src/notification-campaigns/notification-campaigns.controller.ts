import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { NotificationCampaignsService } from './notification-campaigns.service';
import { CreateNotificationTemplateDto } from './dto/notification-template.dto';
import { CreateNotificationSegmentDto } from './dto/notification-segment.dto';
import { CreateNotificationCampaignDto, UpdateNotificationCampaignDto, AudienciaPreviewDto } from './dto/notification-campaign.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES } from '../roles/roles.enum';

@ApiTags('Central de Notificações')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('central-notificacoes')
@Controller('notification-campaigns')
export class NotificationCampaignsController {
  constructor(private readonly svc: NotificationCampaignsService) {}

  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | null {
    if (ADMIN_ROLES.includes(user.role as any)) return tenantIdParam || null;
    return user.tenantId ?? null;
  }

  /* ─── Modelos ─────────────────────────────────────────────────────────── */

  @Get('templates')
  @ApiQuery({ name: 'tenantId', required: false })
  async listTemplates(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listTemplates(this.resolveScope(user, tenantId) ?? undefined);
    return { success: true, data };
  }

  @Post('templates')
  @ApiQuery({ name: 'tenantId', required: false })
  async createTemplate(
    @Body() dto: CreateNotificationTemplateDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub: string },
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createTemplate(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Modelo criado com sucesso', data };
  }

  @Delete('templates/:id')
  async removeTemplate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    await this.svc.removeTemplate(id, userId);
    return { success: true, message: 'Modelo removido' };
  }

  /* ─── Segmentações ────────────────────────────────────────────────────── */

  @Get('segments')
  @ApiQuery({ name: 'tenantId', required: false })
  async listSegments(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listSegments(this.resolveScope(user, tenantId) ?? undefined);
    return { success: true, data };
  }

  @Post('segments')
  @ApiQuery({ name: 'tenantId', required: false })
  async createSegment(
    @Body() dto: CreateNotificationSegmentDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub: string },
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createSegment(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Segmentação criada com sucesso', data };
  }

  @Delete('segments/:id')
  async removeSegment(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    await this.svc.removeSegment(id, userId);
    return { success: true, message: 'Segmentação removida' };
  }

  /* ─── Audiência (prévia) ──────────────────────────────────────────────── */

  @Post('audiencia/preview')
  @ApiQuery({ name: 'tenantId', required: false })
  async previewAudiencia(
    @Body() dto: AudienciaPreviewDto,
    @CurrentUser() user: { role: string; tenantId?: string | null },
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.previewAudiencia(this.resolveScope(user, tenantId), dto);
    return { success: true, data };
  }

  /* ─── Campanhas (envio/agendamento/histórico) ────────────────────────── */

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  async listCampaigns(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listCampaigns(this.resolveScope(user, tenantId) ?? undefined);
    return { success: true, data };
  }

  @Post()
  @ApiQuery({ name: 'tenantId', required: false })
  async createCampaign(
    @Body() dto: CreateNotificationCampaignDto,
    @CurrentUser() user: { role: string; tenantId?: string | null; sub: string },
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createCampaign(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: dto.tipoEnvio === 'AGORA' ? 'Notificação enviada' : 'Notificação agendada', data };
  }

  @Patch(':id')
  async updateCampaign(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateNotificationCampaignDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.updateCampaign(id, dto, userId);
    return { success: true, message: 'Agendamento atualizado', data };
  }

  @Post(':id/cancelar')
  async cancelarCampaign(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const data = await this.svc.cancelarCampaign(id, userId);
    return { success: true, message: 'Agendamento cancelado', data };
  }

  @Post(':id/reenviar')
  async reenviarCampaign(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const data = await this.svc.reenviarCampaign(id, userId);
    return { success: true, message: 'Notificação reenviada', data };
  }
}
