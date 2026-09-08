import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { SecurityService } from './security.service';
import { OccurrenceStatus } from './entities/security-occurrence.entity';
import { IncidentStage } from './entities/security-incident.entity';
import { RiskTarget } from './entities/security-risk-overlay.entity';
import { FraudStatus } from './entities/security-fraud.entity';
import { SecurityRiskArea } from './entities/security-risk-area.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';
import {
  CreateOccurrenceAdminDto, CreateIncidentAdminDto, AdvanceIncidentDto, SetMonitorandoDto,
  CreateFraudAdminDto, CreateBlockAdminDto, CreateRiskAreaAdminDto, UpdateRiskAreaAdminDto,
  AdminTriggerPanicDto, CreateTipAdminDto, UpdateTipAdminDto, UpdateSecurityRulesDto,
  OccurrenceStatusDto, FraudStatusDto, WarnDto,
} from './dto/security-admin.dto';

interface RequestingUser { sub?: string; role: Role; tenantId?: string | null }

const SECURITY_MGMT_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];

@ApiTags('Segurança & Risco')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...SECURITY_MGMT_ROLES)
@RequireModule('seguranca')
@Controller('security')
export class SecurityController {
  constructor(private readonly svc: SecurityService) {}

  // Matriz (ADMIN_ROLES) opera em nome de qualquer franquia via :tenantId; franquia
  // sempre travada no próprio tenant do token — mesmo padrão de hr/accounting/marketing.
  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | undefined {
    // RBAC Closure Audit (item 3 §10): helper único fail-CLOSED — papel de
    // franquia sem tenant vinculado agora recebe 403 em vez de "escopo de rede".
    return resolveTenantScope(user, tenantIdParam);
  }

  // ─── Advertência (auditoria) ───────────────────────────────────────────
  @Post(':tenantId/warnings')
  async warn(@Param('tenantId') t: string, @Body() body: WarnDto, @CurrentUser() user: RequestingUser) {
    await this.svc.warn(this.resolveScope(user, t) as string, user.sub, body.modulo, body.registroAfetado);
    return { success: true, message: 'Advertência registrada' };
  }

  // ─── Central de Ocorrências ─────────────────────────────────────────────
  @Get('occurrences') @ApiQuery({ name: 'tenantId', required: false })
  listOccurrences(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.listOccurrences(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/occurrences')
  createOccurrence(@Param('tenantId') t: string, @Body() dto: CreateOccurrenceAdminDto, @CurrentUser() user: RequestingUser) { return this.svc.createOccurrence(this.resolveScope(user, t) as string, dto, user.sub).then((data) => ({ success: true, message: 'Ocorrência registrada', data })); }
  @Patch('occurrences/:id/status')
  updateOccurrenceStatus(@Param('id') id: string, @Body() body: OccurrenceStatusDto, @CurrentUser() user: RequestingUser) { return this.svc.updateOccurrenceStatus(id, body.status as OccurrenceStatus, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Status atualizado', data })); }

  // ─── Gestão de Incidentes ───────────────────────────────────────────────
  @Get('incidents') @ApiQuery({ name: 'tenantId', required: false })
  listIncidents(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.listIncidents(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/incidents')
  createIncident(@Param('tenantId') t: string, @Body() dto: CreateIncidentAdminDto, @CurrentUser() user: RequestingUser) { return this.svc.createIncident(this.resolveScope(user, t) as string, dto, user.sub).then((data) => ({ success: true, message: 'Incidente criado', data })); }
  @Patch('incidents/:id/etapa')
  advanceIncident(@Param('id') id: string, @Body() body: AdvanceIncidentDto, @CurrentUser() user: RequestingUser) { return this.svc.advanceIncidentStage(id, body.etapa, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Incidente avançou de etapa', data })); }

  // ─── Monitoramento de Risco ─────────────────────────────────────────────
  @Get('risk-overlay') @ApiQuery({ name: 'alvoTipo', required: true }) @ApiQuery({ name: 'tenantId', required: false })
  listRiskOverlay(@CurrentUser() user: RequestingUser, @Query('alvoTipo') alvoTipo: RiskTarget, @Query('tenantId') t?: string) { return this.svc.listRiskOverlay(alvoTipo, this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Patch('risk-overlay/:alvoTipo/:alvoId')
  setMonitorando(@Param('alvoTipo') alvoTipo: RiskTarget, @Param('alvoId') alvoId: string, @Body() body: SetMonitorandoDto, @CurrentUser() user: RequestingUser) {
    return this.svc.setMonitorando(alvoTipo, alvoId, this.resolveScope(user, body.tenantId) as string, body.monitorando, user.sub).then((data) => ({ success: true, message: 'Monitoramento atualizado', data }));
  }

  // ─── Central de Fraudes ─────────────────────────────────────────────────
  @Get('frauds') @ApiQuery({ name: 'tenantId', required: false })
  listFrauds(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.listFrauds(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/frauds')
  createFraud(@Param('tenantId') t: string, @Body() dto: CreateFraudAdminDto, @CurrentUser() user: RequestingUser) { return this.svc.createFraud(this.resolveScope(user, t) as string, { ...dto, detectadoEm: new Date(dto.detectadoEm) }, user.sub).then((data) => ({ success: true, message: 'Fraude registrada', data })); }
  @Patch('frauds/:id/status')
  updateFraudStatus(@Param('id') id: string, @Body() body: FraudStatusDto, @CurrentUser() user: RequestingUser) { return this.svc.updateFraudStatus(id, body.status as FraudStatus, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Status atualizado', data })); }

  // ─── Bloqueios ───────────────────────────────────────────────────────────
  @Get('blocks') @ApiQuery({ name: 'tenantId', required: false })
  listBlocks(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.listBlocks(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/blocks')
  createBlock(@Param('tenantId') t: string, @Body() dto: CreateBlockAdminDto, @CurrentUser() user: RequestingUser) { return this.svc.createBlock(this.resolveScope(user, t) as string, dto, user.sub).then((data) => ({ success: true, message: 'Bloqueio registrado', data })); }
  @Patch('blocks/:id/desbloquear')
  unblock(@Param('id') id: string, @CurrentUser() user: RequestingUser) { return this.svc.unblock(id, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Desbloqueado', data })); }

  // ─── Botões de Pânico ────────────────────────────────────────────────────
  @Get('panic') @ApiQuery({ name: 'tenantId', required: false })
  listPanic(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.listPanicEvents(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }

  // Quem aciona o pânico é a própria vítima em campo (motorista/passageiro durante uma
  // corrida) — por isso essa rota, e só ela, também libera DRIVER/PASSENGER. GATE
  // SECURITY 1.0 (achado crítico — Role Escalation/spoofing): antes desta correção,
  // `dto` ia direto pro `svc.triggerPanic()` administrativo, então um DRIVER/PASSENGER
  // autenticado podia informar QUALQUER `motoristaId`/`passageiroId` no corpo e acionar
  // um pânico "em nome" de outra pessoa (falso alarme atribuído a um terceiro). Agora,
  // para esses dois papéis, o ator é sempre resolvido pelo JWT (mesma rota usada pelo
  // app), igual ao self-service em security-driver/passenger.controller.ts — só
  // SECURITY_MGMT_ROLES (Central Operacional simulando um acionamento) pode declarar
  // explicitamente o alvo.
  @Post(':tenantId/panic')
  @Roles(...SECURITY_MGMT_ROLES, Role.DRIVER, Role.PASSENGER)
  triggerPanic(@Param('tenantId') t: string, @Body() dto: AdminTriggerPanicDto, @CurrentUser() user: RequestingUser) {
    if (user.role === Role.DRIVER) {
      return this.svc.triggerPanicSelf(user.sub as string, dto.lat, dto.lng, dto.observacoes).then((data) => ({ success: true, message: 'Pânico acionado', data }));
    }
    if (user.role === Role.PASSENGER) {
      return this.svc.triggerPanicSelfPassenger(user.sub as string, dto.lat, dto.lng, dto.observacoes).then((data) => ({ success: true, message: 'Pânico acionado', data }));
    }
    return this.svc.triggerPanic(this.resolveScope(user, t) as string, dto).then((data) => ({ success: true, message: 'Pânico acionado', data }));
  }

  @Patch('panic/:id/reconhecer')
  acknowledgePanic(@Param('id') id: string, @CurrentUser() user: RequestingUser) { return this.svc.acknowledgePanic(id, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Pânico reconhecido', data })); }
  @Patch('panic/:id/encerrar')
  closePanic(@Param('id') id: string, @CurrentUser() user: RequestingUser) { return this.svc.closePanic(id, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Pânico encerrado', data })); }

  // ─── Áreas de Risco ─────────────────────────────────────────────────────
  @Get('risk-areas') @ApiQuery({ name: 'tenantId', required: false })
  listRiskAreas(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.listRiskAreas(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  @Post(':tenantId/risk-areas')
  createRiskArea(@Param('tenantId') t: string, @Body() dto: CreateRiskAreaAdminDto, @CurrentUser() user: RequestingUser) { return this.svc.createRiskArea(this.resolveScope(user, t) as string, dto as unknown as Partial<SecurityRiskArea>, user.sub).then((data) => ({ success: true, message: 'Área de risco criada', data })); }
  @Patch('risk-areas/:id')
  updateRiskArea(@Param('id') id: string, @Body() dto: UpdateRiskAreaAdminDto, @CurrentUser() user: RequestingUser) { return this.svc.updateRiskArea(id, dto as unknown as Partial<SecurityRiskArea>, this.resolveScope(user), user.sub).then((data) => ({ success: true, message: 'Área de risco atualizada', data })); }
  @Delete('risk-areas/:id')
  async removeRiskArea(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.removeRiskArea(id, this.resolveScope(user), user.sub); return { success: true, message: 'Área de risco removida' }; }

  // ─── Central de Segurança educativa (conteúdo da tela SOS do app) ──────
  @Get('tips') @ApiQuery({ name: 'tenantId', required: false })
  listTips(@CurrentUser() user: RequestingUser, @Query('tenantId') t?: string) { return this.svc.listTipsAdmin(this.resolveScope(user, t)).then((data) => ({ success: true, data })); }
  // Rota SEM :tenantId no path (diferente de occurrences/incidents/frauds/
  // blocks/panic/risk-areas acima) — conteúdo educativo é o único recurso de
  // Segurança & Risco que pode ser "rede inteira" (tenantId nulo), igual
  // help_articles; um path param nunca representa null (?tenantId= sim).
  @Post('tips') @ApiQuery({ name: 'tenantId', required: false })
  createTip(@Query('tenantId') t: string | undefined, @Body() dto: CreateTipAdminDto, @CurrentUser() user: RequestingUser) { return this.svc.createTip(this.resolveScope(user, t) ?? null, dto).then((data) => ({ success: true, message: 'Conteúdo criado', data })); }
  @Patch('tips/:id')
  updateTip(@Param('id') id: string, @Body() dto: UpdateTipAdminDto, @CurrentUser() user: RequestingUser) { return this.svc.updateTip(id, dto, this.resolveScope(user)).then((data) => ({ success: true, message: 'Conteúdo atualizado', data })); }
  @Delete('tips/:id')
  async removeTip(@Param('id') id: string, @CurrentUser() user: RequestingUser) { await this.svc.removeTip(id, this.resolveScope(user)); return { success: true, message: 'Conteúdo removido' }; }

  // ─── Regras de Segurança ────────────────────────────────────────────────
  @Get('rules/:tenantId')
  getRules(@Param('tenantId') t: string, @CurrentUser() user: RequestingUser) { return this.svc.getRules(this.resolveScope(user, t) as string).then((data) => ({ success: true, data })); }
  @Patch('rules/:tenantId')
  updateRules(@Param('tenantId') t: string, @Body() dto: UpdateSecurityRulesDto, @CurrentUser() user: RequestingUser) { return this.svc.updateRules(this.resolveScope(user, t) as string, dto as any, user.sub).then((data) => ({ success: true, message: 'Regras atualizadas', data })); }
}
