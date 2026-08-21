import { Controller, Get, Post, Body, Param, Query, UseGuards, ParseUUIDPipe, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { HelpArticlesService } from './help-articles.service';
import { ArticleFeedbackDto } from './dto/feedback.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// Central de Ajuda — app motorista (FAQScreen). Só leitura + interação
// própria (favoritar/avaliar) — todo o conteúdo é editorial, gerido pelo
// Painel Master (help-articles-admin.controller.ts). tenantId nunca vem do
// cliente: sempre resolvido a partir do motorista logado (JWT), mesmo padrão
// de motoristas/me/* (driver-payment-methods.controller.ts).
@ApiTags('Central de Ajuda do Motorista — App')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.DRIVER)
@Controller('motoristas/me/help')
export class HelpArticlesDriverController {
  constructor(private readonly svc: HelpArticlesService) {}

  @Get('categories')
  @ApiOperation({ summary: 'Categorias ativas visíveis pro motorista (rede + próprio tenant)' })
  async categories(@CurrentUser('sub') userId: string) {
    const { tenantId } = await this.svc.resolveMotorista(userId);
    const data = await this.svc.listCategoriesForDriver(tenantId);
    return { success: true, data };
  }

  @Get('articles')
  @ApiOperation({ summary: 'Artigos publicados, com filtro opcional de categoria/destaque' })
  @ApiQuery({ name: 'categoriaId', required: false })
  @ApiQuery({ name: 'destaque', required: false })
  async articles(
    @CurrentUser('sub') userId: string,
    @Query('categoriaId') categoriaId?: string,
    @Query('destaque') destaque?: string,
  ) {
    const { tenantId } = await this.svc.resolveMotorista(userId);
    const data = await this.svc.listArticlesForDriver(tenantId, categoriaId, destaque === undefined ? undefined : destaque === 'true');
    return { success: true, data };
  }

  // Precisa vir antes de 'articles/:id' — mesmo achado real de ordering já
  // documentado em vários outros controllers deste projeto.
  @Get('articles/popular')
  @ApiOperation({ summary: 'Artigos mais visualizados — "Perguntas Mais Acessadas"' })
  async popular(@CurrentUser('sub') userId: string) {
    const { tenantId } = await this.svc.resolveMotorista(userId);
    const data = await this.svc.popularForDriver(tenantId);
    return { success: true, data };
  }

  @Get('articles/:id')
  @ApiOperation({ summary: 'Detalhe do artigo — incrementa contagem de visualizações' })
  async articleDetail(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const { id: motoristaId, tenantId } = await this.svc.resolveMotorista(userId);
    const data = await this.svc.getArticleForDriver(id, tenantId, motoristaId);
    return { success: true, data };
  }

  @Post('articles/:id/feedback')
  @ApiOperation({ summary: '"Essa informação ajudou você?" — 👍/👎' })
  async feedback(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ArticleFeedbackDto, @CurrentUser('sub') userId: string) {
    const { id: motoristaId, tenantId } = await this.svc.resolveMotorista(userId);
    await this.svc.setFeedback(id, tenantId, motoristaId, dto.util);
    return { success: true, message: 'Obrigado pelo retorno!' };
  }

  @Post('articles/:id/favorite')
  @ApiOperation({ summary: 'Alterna favorito (favorita se não era, remove se já era)' })
  async favorite(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const { id: motoristaId, tenantId } = await this.svc.resolveMotorista(userId);
    const data = await this.svc.toggleFavorite(id, tenantId, motoristaId);
    return { success: true, data };
  }

  @Get('favorites')
  @ApiOperation({ summary: 'Artigos favoritados pelo motorista logado' })
  async favorites(@CurrentUser('sub') userId: string) {
    const { id: motoristaId } = await this.svc.resolveMotorista(userId);
    const data = await this.svc.listFavorites(motoristaId);
    return { success: true, data };
  }

  @Get('faq')
  @ApiOperation({ summary: 'Perguntas frequentes curtas (categoria + pergunta + resposta)' })
  @ApiQuery({ name: 'categoriaId', required: false })
  async faq(@CurrentUser('sub') userId: string, @Query('categoriaId') categoriaId?: string) {
    const { tenantId } = await this.svc.resolveMotorista(userId);
    const data = await this.svc.listFaqForDriver(tenantId, categoriaId);
    return { success: true, data };
  }

  @Get('search')
  @ApiOperation({ summary: 'Busca em perguntas, respostas, artigos e palavras-chave' })
  @ApiQuery({ name: 'q', required: true })
  async search(@CurrentUser('sub') userId: string, @Query('q') q?: string) {
    if (!q || !q.trim()) throw new BadRequestException('Informe o termo de busca (?q=)');
    const { tenantId } = await this.svc.resolveMotorista(userId);
    const data = await this.svc.search(tenantId, q.trim());
    return { success: true, data };
  }
}
