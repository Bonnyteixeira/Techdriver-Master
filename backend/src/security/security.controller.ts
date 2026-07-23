import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { SecurityService } from './security.service';
import { OccurrenceStatus } from './entities/security-occurrence.entity';
import { IncidentStage } from './entities/security-incident.entity';
import { RiskTarget } from './entities/security-risk-overlay.entity';
import { FraudStatus } from './entities/security-fraud.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Segurança & Risco')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('seguranca')
@Controller('security')
export class SecurityController {
  constructor(private readonly svc: SecurityService) {}

  // ─── Advertência (auditoria) ───────────────────────────────────────────
  @Post(':tenantId/warnings')
  async warn(@Param('tenantId') t: string, @Body() body: { modulo: string; registroAfetado: string }, @CurrentUser('sub') u?: string) {
    await this.svc.warn(t, u, body.modulo, body.registroAfetado);
    return { success: true, message: 'Advertência registrada' };
  }

  // ─── Central de Ocorrências ─────────────────────────────────────────────
  @Get('occurrences') @ApiQuery({ name: 'tenantId', required: false })
  listOccurrences(@Query('tenantId') t?: string) { return this.svc.listOccurrences(t).then((data) => ({ success: true, data })); }
  @Post(':tenantId/occurrences')
  createOccurrence(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.createOccurrence(t, dto, u).then((data) => ({ success: true, message: 'Ocorrência registrada', data })); }
  @Patch('occurrences/:id/status')
  updateOccurrenceStatus(@Param('id') id: string, @Body('status') status: OccurrenceStatus, @CurrentUser('sub') u?: string) { return this.svc.updateOccurrenceStatus(id, status, u).then((data) => ({ success: true, message: 'Status atualizado', data })); }

  // ─── Gestão de Incidentes ───────────────────────────────────────────────
  @Get('incidents') @ApiQuery({ name: 'tenantId', required: false })
  listIncidents(@Query('tenantId') t?: string) { return this.svc.listIncidents(t).then((data) => ({ success: true, data })); }
  @Post(':tenantId/incidents')
  createIncident(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.createIncident(t, dto, u).then((data) => ({ success: true, message: 'Incidente criado', data })); }
  @Patch('incidents/:id/etapa')
  advanceIncident(@Param('id') id: string, @Body('etapa') etapa: IncidentStage, @CurrentUser('sub') u?: string) { return this.svc.advanceIncidentStage(id, etapa, u).then((data) => ({ success: true, message: 'Incidente avançou de etapa', data })); }

  // ─── Monitoramento de Risco ─────────────────────────────────────────────
  @Get('risk-overlay') @ApiQuery({ name: 'alvoTipo', required: true }) @ApiQuery({ name: 'tenantId', required: false })
  listRiskOverlay(@Query('alvoTipo') alvoTipo: RiskTarget, @Query('tenantId') t?: string) { return this.svc.listRiskOverlay(alvoTipo, t).then((data) => ({ success: true, data })); }
  @Patch('risk-overlay/:alvoTipo/:alvoId')
  setMonitorando(@Param('alvoTipo') alvoTipo: RiskTarget, @Param('alvoId') alvoId: string, @Body() body: { tenantId: string; monitorando: boolean }, @CurrentUser('sub') u?: string) {
    return this.svc.setMonitorando(alvoTipo, alvoId, body.tenantId, body.monitorando, u).then((data) => ({ success: true, message: 'Monitoramento atualizado', data }));
  }

  // ─── Central de Fraudes ─────────────────────────────────────────────────
  @Get('frauds') @ApiQuery({ name: 'tenantId', required: false })
  listFrauds(@Query('tenantId') t?: string) { return this.svc.listFrauds(t).then((data) => ({ success: true, data })); }
  @Post(':tenantId/frauds')
  createFraud(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.createFraud(t, dto, u).then((data) => ({ success: true, message: 'Fraude registrada', data })); }
  @Patch('frauds/:id/status')
  updateFraudStatus(@Param('id') id: string, @Body('status') status: FraudStatus, @CurrentUser('sub') u?: string) { return this.svc.updateFraudStatus(id, status, u).then((data) => ({ success: true, message: 'Status atualizado', data })); }

  // ─── Bloqueios ───────────────────────────────────────────────────────────
  @Get('blocks') @ApiQuery({ name: 'tenantId', required: false })
  listBlocks(@Query('tenantId') t?: string) { return this.svc.listBlocks(t).then((data) => ({ success: true, data })); }
  @Post(':tenantId/blocks')
  createBlock(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.createBlock(t, dto, u).then((data) => ({ success: true, message: 'Bloqueio registrado', data })); }
  @Patch('blocks/:id/desbloquear')
  unblock(@Param('id') id: string, @CurrentUser('sub') u?: string) { return this.svc.unblock(id, u).then((data) => ({ success: true, message: 'Desbloqueado', data })); }

  // ─── Botões de Pânico ────────────────────────────────────────────────────
  @Get('panic') @ApiQuery({ name: 'tenantId', required: false })
  listPanic(@Query('tenantId') t?: string) { return this.svc.listPanicEvents(t).then((data) => ({ success: true, data })); }
  @Post(':tenantId/panic')
  triggerPanic(@Param('tenantId') t: string, @Body() dto: any) { return this.svc.triggerPanic(t, dto).then((data) => ({ success: true, message: 'Pânico acionado', data })); }
  @Patch('panic/:id/reconhecer')
  acknowledgePanic(@Param('id') id: string, @CurrentUser('sub') u?: string) { return this.svc.acknowledgePanic(id, u).then((data) => ({ success: true, message: 'Pânico reconhecido', data })); }
  @Patch('panic/:id/encerrar')
  closePanic(@Param('id') id: string, @CurrentUser('sub') u?: string) { return this.svc.closePanic(id, u).then((data) => ({ success: true, message: 'Pânico encerrado', data })); }

  // ─── Áreas de Risco ─────────────────────────────────────────────────────
  @Get('risk-areas') @ApiQuery({ name: 'tenantId', required: false })
  listRiskAreas(@Query('tenantId') t?: string) { return this.svc.listRiskAreas(t).then((data) => ({ success: true, data })); }
  @Post(':tenantId/risk-areas')
  createRiskArea(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.createRiskArea(t, dto, u).then((data) => ({ success: true, message: 'Área de risco criada', data })); }
  @Patch('risk-areas/:id')
  updateRiskArea(@Param('id') id: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.updateRiskArea(id, dto, u).then((data) => ({ success: true, message: 'Área de risco atualizada', data })); }
  @Delete('risk-areas/:id')
  async removeRiskArea(@Param('id') id: string, @CurrentUser('sub') u?: string) { await this.svc.removeRiskArea(id, u); return { success: true, message: 'Área de risco removida' }; }

  // ─── Regras de Segurança ────────────────────────────────────────────────
  @Get('rules/:tenantId')
  getRules(@Param('tenantId') t: string) { return this.svc.getRules(t).then((data) => ({ success: true, data })); }
  @Patch('rules/:tenantId')
  updateRules(@Param('tenantId') t: string, @Body() dto: any, @CurrentUser('sub') u?: string) { return this.svc.updateRules(t, dto, u).then((data) => ({ success: true, message: 'Regras atualizadas', data })); }
}
