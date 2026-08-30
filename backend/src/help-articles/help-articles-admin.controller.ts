import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { HelpArticlesService, RequestingUser } from './help-articles.service';
import { CreateHelpCategoryDto, UpdateHelpCategoryDto } from './dto/help-category.dto';
import { CreateHelpArticleDto, UpdateHelpArticleDto } from './dto/help-article.dto';
import { CreateHelpFaqItemDto, UpdateHelpFaqItemDto } from './dto/help-faq-item.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScopeOrNull } from '../common/utils/tenant-scope.util';

// Administração da Central de Ajuda do Motorista (Painel Master → Central de
// Suporte). Conteúdo editorial puro — nunca hardcoded no app (ver
// help-articles-driver.controller.ts, que só lê). Mesmos papéis já usados
// pros outros recursos de Central de Suporte (support.controller.ts).
const HELP_ADMIN_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];

@ApiTags('Central de Ajuda do Motorista — Admin')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...HELP_ADMIN_ROLES)
@Controller('support/help')
export class HelpArticlesAdminController {
  constructor(private readonly svc: HelpArticlesService) {}

  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | null {
    // RBAC Closure Audit (item 3 §10): helper único fail-CLOSED — papel de
    // franquia sem tenant vinculado agora recebe 403 em vez de "escopo de rede".
    return resolveTenantScopeOrNull(user, tenantIdParam);
  }

  /* ─── Categorias ──────────────────────────────────────────────────────── */

  @Get('categories')
  @ApiQuery({ name: 'tenantId', required: false })
  async listCategories(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listCategoriesAdmin(this.resolveScope(user, tenantId) ?? undefined);
    return { success: true, data };
  }

  @Post('categories')
  @ApiQuery({ name: 'tenantId', required: false })
  async createCategory(@Body() dto: CreateHelpCategoryDto, @CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.createCategory(this.resolveScope(user, tenantId), dto);
    return { success: true, message: 'Categoria criada', data };
  }

  @Patch('categories/:id')
  async updateCategory(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHelpCategoryDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateCategory(id, dto, user);
    return { success: true, message: 'Categoria atualizada', data };
  }

  @Delete('categories/:id')
  async removeCategory(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeCategory(id, user);
    return { success: true, message: 'Categoria removida' };
  }

  /* ─── Artigos ─────────────────────────────────────────────────────────── */

  @Get('articles')
  @ApiQuery({ name: 'tenantId', required: false })
  async listArticles(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listArticlesAdmin(this.resolveScope(user, tenantId) ?? undefined);
    return { success: true, data };
  }

  @Post('articles')
  @ApiQuery({ name: 'tenantId', required: false })
  async createArticle(
    @Body() dto: CreateHelpArticleDto,
    @CurrentUser() user: RequestingUser,
    @CurrentUser('name') autor: string,
    @Query('tenantId') tenantId?: string,
  ) {
    const data = await this.svc.createArticle(this.resolveScope(user, tenantId), dto, autor);
    return { success: true, message: 'Artigo criado', data };
  }

  @Patch('articles/:id')
  async updateArticle(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHelpArticleDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateArticle(id, dto, user);
    return { success: true, message: 'Artigo atualizado', data };
  }

  @Delete('articles/:id')
  async removeArticle(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeArticle(id, user);
    return { success: true, message: 'Artigo removido' };
  }

  /* ─── FAQ ─────────────────────────────────────────────────────────────── */

  @Get('faq')
  @ApiQuery({ name: 'tenantId', required: false })
  async listFaq(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listFaqAdmin(this.resolveScope(user, tenantId) ?? undefined);
    return { success: true, data };
  }

  @Post('faq')
  @ApiQuery({ name: 'tenantId', required: false })
  async createFaq(@Body() dto: CreateHelpFaqItemDto, @CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.createFaqItem(this.resolveScope(user, tenantId), dto);
    return { success: true, message: 'Pergunta criada', data };
  }

  @Patch('faq/:id')
  async updateFaq(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHelpFaqItemDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateFaqItem(id, dto, user);
    return { success: true, message: 'Pergunta atualizada', data };
  }

  @Delete('faq/:id')
  async removeFaq(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeFaqItem(id, user);
    return { success: true, message: 'Pergunta removida' };
  }
}
