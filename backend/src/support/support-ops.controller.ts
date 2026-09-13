import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SupportOpsService } from './support-ops.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScopeOrNull } from '../common/utils/tenant-scope.util';
import { RequestingUser } from './support.controller';
import { UpsertSlaConfigDto } from './dto/sla-config.dto';
import { UpsertTeamMemberDto } from './dto/team-member.dto';
import { CreateKnowledgeArticleDto, UpdateKnowledgeArticleDto } from './dto/knowledge-article.dto';
import { CreateFaqItemDto, UpdateFaqItemDto } from './dto/faq-item.dto';

const OPS_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];

@ApiTags('Support Ops (SLA / Equipes / Base de Conhecimento / FAQ)')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...OPS_ROLES)
@Controller('support')
export class SupportOpsController {
  constructor(private readonly svc: SupportOpsService) {}

  private resolveScope(user: RequestingUser, tenantIdParam?: string): string | null {
    return resolveTenantScopeOrNull(user, tenantIdParam);
  }

  /* ─── SLA ─────────────────────────────────────────────────────────────── */

  @Get('sla-configs')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Listar configurações de SLA (efetivo: próprio tenant > global > padrão de fábrica)' })
  async listSlaConfigs(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listSlaConfigs(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Post('sla-configs')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Criar/atualizar configuração de SLA de uma categoria' })
  async upsertSlaConfig(@Body() dto: UpsertSlaConfigDto, @CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.upsertSlaConfig(this.resolveScope(user, tenantId), dto, user);
    return { success: true, message: 'SLA atualizado', data };
  }

  /* ─── Equipes ─────────────────────────────────────────────────────────── */

  @Get('team-members')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Listar overlay de equipe de suporte' })
  async listTeamMembers(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listTeamMembers(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Post('team-members')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Escalar/atualizar funcionário na equipe de suporte' })
  async upsertTeamMember(@Body() dto: UpsertTeamMemberDto, @CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.upsertTeamMember(this.resolveScope(user, tenantId), dto, user);
    return { success: true, message: 'Equipe atualizada', data };
  }

  @Delete('team-members/:funcionarioId')
  @ApiOperation({ summary: 'Remover funcionário da equipe de suporte' })
  async removeTeamMember(@Param('funcionarioId', ParseUUIDPipe) funcionarioId: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeTeamMember(funcionarioId, user);
    return { success: true, message: 'Removido da equipe' };
  }

  /* ─── Base de Conhecimento ────────────────────────────────────────────── */

  @Get('knowledge-articles')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Listar artigos da Base de Conhecimento' })
  async listKnowledgeArticles(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listKnowledgeArticles(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Post('knowledge-articles')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Criar artigo' })
  async createKnowledgeArticle(@Body() dto: CreateKnowledgeArticleDto, @CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.createKnowledgeArticle(this.resolveScope(user, tenantId), dto, user.email ?? user.sub, user);
    return { success: true, message: 'Artigo criado', data };
  }

  @Patch('knowledge-articles/:id')
  @ApiOperation({ summary: 'Editar artigo' })
  async updateKnowledgeArticle(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateKnowledgeArticleDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateKnowledgeArticle(id, dto, user);
    return { success: true, message: 'Artigo atualizado', data };
  }

  @Delete('knowledge-articles/:id')
  @ApiOperation({ summary: 'Remover artigo' })
  async removeKnowledgeArticle(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeKnowledgeArticle(id, user);
    return { success: true, message: 'Artigo removido' };
  }

  /* ─── FAQ ─────────────────────────────────────────────────────────────── */

  @Get('faq-items')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Listar perguntas frequentes internas' })
  async listFaqItems(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listFaqItems(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Post('faq-items')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Criar pergunta' })
  async createFaqItem(@Body() dto: CreateFaqItemDto, @CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.createFaqItem(this.resolveScope(user, tenantId), dto, user);
    return { success: true, message: 'Pergunta criada', data };
  }

  @Patch('faq-items/:id')
  @ApiOperation({ summary: 'Editar pergunta' })
  async updateFaqItem(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFaqItemDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateFaqItem(id, dto, user);
    return { success: true, message: 'Pergunta atualizada', data };
  }

  @Delete('faq-items/:id')
  @ApiOperation({ summary: 'Remover pergunta' })
  async removeFaqItem(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeFaqItem(id, user);
    return { success: true, message: 'Pergunta removida' };
  }

  @Patch('faq-items/:idA/swap/:idB')
  @ApiOperation({ summary: 'Trocar a ordem entre duas perguntas (mover pra cima/baixo)' })
  async swapFaqOrder(@Param('idA', ParseUUIDPipe) idA: string, @Param('idB', ParseUUIDPipe) idB: string, @CurrentUser() user: RequestingUser) {
    await this.svc.swapFaqOrder(idA, idB, user);
    return { success: true, message: 'Ordem atualizada' };
  }
}
