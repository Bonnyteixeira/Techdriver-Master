import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { HelpCategory } from './entities/help-category.entity';
import { HelpArticle, HelpArticleStatus } from './entities/help-article.entity';
import { HelpFaqItem, HelpFaqStatus } from './entities/help-faq-item.entity';
import { HelpArticleFavorite } from './entities/help-article-favorite.entity';
import { HelpArticleFeedback } from './entities/help-article-feedback.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { CreateHelpCategoryDto, UpdateHelpCategoryDto } from './dto/help-category.dto';
import { CreateHelpArticleDto, UpdateHelpArticleDto } from './dto/help-article.dto';
import { CreateHelpFaqItemDto, UpdateHelpFaqItemDto } from './dto/help-faq-item.dto';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

function assertTenantAccess(resourceTenantId: string | null | undefined, requester: RequestingUser): void {
  if (ADMIN_ROLES.includes(requester.role)) return;
  if ((resourceTenantId ?? null) !== (requester.tenantId ?? null)) {
    throw new ForbiddenException('Acesso negado a recurso de outro tenant');
  }
}

@Injectable()
export class HelpArticlesService {
  constructor(
    @InjectRepository(HelpCategory) private readonly categoryRepo: Repository<HelpCategory>,
    @InjectRepository(HelpArticle) private readonly articleRepo: Repository<HelpArticle>,
    @InjectRepository(HelpFaqItem) private readonly faqRepo: Repository<HelpFaqItem>,
    @InjectRepository(HelpArticleFavorite) private readonly favoriteRepo: Repository<HelpArticleFavorite>,
    @InjectRepository(HelpArticleFeedback) private readonly feedbackRepo: Repository<HelpArticleFeedback>,
    @InjectRepository(Motorista) private readonly motoristaRepo: Repository<Motorista>,
    @InjectRepository(Passageiro) private readonly passageiroRepo: Repository<Passageiro>,
  ) {}

  /* ─────────────────────────── Admin — Categorias ──────────────────────── */

  async listCategoriesAdmin(tenantId?: string): Promise<HelpCategory[]> {
    const q = this.categoryRepo.createQueryBuilder('c').orderBy('c.ordem', 'ASC');
    if (tenantId) q.where('c.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createCategory(tenantId: string | null, dto: CreateHelpCategoryDto): Promise<HelpCategory> {
    return this.categoryRepo.save(this.categoryRepo.create({ ...dto, tenantId }));
  }

  async updateCategory(id: string, dto: UpdateHelpCategoryDto, requester: RequestingUser): Promise<HelpCategory> {
    const atual = await this.categoryRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Categoria não encontrada');
    assertTenantAccess(atual.tenantId, requester);
    await this.categoryRepo.update(id, dto);
    return this.categoryRepo.findOne({ where: { id } }) as Promise<HelpCategory>;
  }

  async removeCategory(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.categoryRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Categoria não encontrada');
    assertTenantAccess(atual.tenantId, requester);
    await this.categoryRepo.delete(id);
  }

  /* ──────────────────────────── Admin — Artigos ────────────────────────── */

  async listArticlesAdmin(tenantId?: string): Promise<HelpArticle[]> {
    const q = this.articleRepo.createQueryBuilder('a').orderBy('a.ordem', 'ASC').addOrderBy('a.created_at', 'DESC');
    if (tenantId) q.where('a.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createArticle(tenantId: string | null, dto: CreateHelpArticleDto, autor?: string): Promise<HelpArticle> {
    return this.articleRepo.save(this.articleRepo.create({ ...dto, tenantId, autor: autor ?? null }));
  }

  async updateArticle(id: string, dto: UpdateHelpArticleDto, requester: RequestingUser): Promise<HelpArticle> {
    const atual = await this.articleRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Artigo não encontrado');
    assertTenantAccess(atual.tenantId, requester);
    await this.articleRepo.update(id, dto);
    return this.articleRepo.findOne({ where: { id } }) as Promise<HelpArticle>;
  }

  async removeArticle(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.articleRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Artigo não encontrado');
    assertTenantAccess(atual.tenantId, requester);
    await this.articleRepo.delete(id);
  }

  /* ───────────────────────────── Admin — FAQ ───────────────────────────── */

  async listFaqAdmin(tenantId?: string): Promise<HelpFaqItem[]> {
    const q = this.faqRepo.createQueryBuilder('f').orderBy('f.ordem', 'ASC');
    if (tenantId) q.where('f.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createFaqItem(tenantId: string | null, dto: CreateHelpFaqItemDto): Promise<HelpFaqItem> {
    return this.faqRepo.save(this.faqRepo.create({ ...dto, tenantId }));
  }

  async updateFaqItem(id: string, dto: UpdateHelpFaqItemDto, requester: RequestingUser): Promise<HelpFaqItem> {
    const atual = await this.faqRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Pergunta não encontrada');
    assertTenantAccess(atual.tenantId, requester);
    await this.faqRepo.update(id, dto);
    return this.faqRepo.findOne({ where: { id } }) as Promise<HelpFaqItem>;
  }

  async removeFaqItem(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.faqRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Pergunta não encontrada');
    assertTenantAccess(atual.tenantId, requester);
    await this.faqRepo.delete(id);
  }

  /* ────────────────────── App Motorista — leitura ──────────────────────── */

  // BR-MOT-xxx (self-service): o app nunca manda o tenantId, só o JWT — evita
  // um motorista forjar acesso a conteúdo de outra franquia.
  async resolveMotorista(userId: string): Promise<{ id: string; tenantId: string }> {
    const motorista = await this.motoristaRepo.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado');
    return { id: motorista.id, tenantId: motorista.tenantId };
  }

  // Mesma central de ajuda, agora reaproveitada pelo app passageiro
  // (mobile/src/modules/shared/faq) — mesmo raciocínio de resolveMotorista.
  async resolvePassageiro(userId: string): Promise<{ id: string; tenantId: string }> {
    const passageiro = await this.passageiroRepo.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado');
    return { id: passageiro.id, tenantId: passageiro.tenantId };
  }

  private scopeArticles(tenantId: string) {
    return this.articleRepo.createQueryBuilder('a')
      .where('(a.tenant_id IS NULL OR a.tenant_id = :tenantId)', { tenantId })
      .andWhere('a.status = :status', { status: HelpArticleStatus.PUBLICADO });
  }

  async listCategoriesForDriver(tenantId: string): Promise<HelpCategory[]> {
    return this.categoryRepo.createQueryBuilder('c')
      .where('(c.tenant_id IS NULL OR c.tenant_id = :tenantId)', { tenantId })
      .andWhere('c.ativo = true')
      .orderBy('c.ordem', 'ASC')
      .getMany();
  }

  async listArticlesForDriver(tenantId: string, categoriaId?: string, destaque?: boolean): Promise<HelpArticle[]> {
    const q = this.scopeArticles(tenantId).orderBy('a.ordem', 'ASC').addOrderBy('a.created_at', 'DESC');
    if (categoriaId) q.andWhere('a.categoria_id = :categoriaId', { categoriaId });
    if (destaque !== undefined) q.andWhere('a.destaque = :destaque', { destaque });
    return q.getMany();
  }

  async popularForDriver(tenantId: string, limit = 10): Promise<HelpArticle[]> {
    return this.scopeArticles(tenantId).orderBy('a.visualizacoes_count', 'DESC').take(limit).getMany();
  }

  async getArticleForDriver(id: string, tenantId: string, motoristaId: string): Promise<HelpArticle & { favorito: boolean }> {
    const artigo = await this.scopeArticles(tenantId).andWhere('a.id = :id', { id }).getOne();
    if (!artigo) throw new NotFoundException('Artigo não encontrado');
    await this.articleRepo.increment({ id }, 'visualizacoesCount', 1);
    const favorito = !!(await this.favoriteRepo.findOne({ where: { articleId: id, motoristaId } }));
    return { ...artigo, visualizacoesCount: artigo.visualizacoesCount + 1, favorito };
  }

  async listFaqForDriver(tenantId: string, categoriaId?: string): Promise<HelpFaqItem[]> {
    const q = this.faqRepo.createQueryBuilder('f')
      .where('(f.tenant_id IS NULL OR f.tenant_id = :tenantId)', { tenantId })
      .andWhere('f.status = :status', { status: HelpFaqStatus.ATIVO })
      .orderBy('f.ordem', 'ASC');
    if (categoriaId) q.andWhere('f.categoria_id = :categoriaId', { categoriaId });
    return q.getMany();
  }

  async search(tenantId: string, termo: string): Promise<{ articles: HelpArticle[]; faq: HelpFaqItem[] }> {
    const like = `%${termo.toLowerCase()}%`;
    const articles = await this.scopeArticles(tenantId)
      .andWhere('(LOWER(a.titulo) LIKE :like OR LOWER(a.resumo) LIKE :like OR LOWER(a.conteudo) LIKE :like OR LOWER(a.tags::text) LIKE :like)', { like })
      .orderBy('a.visualizacoes_count', 'DESC')
      .getMany();
    const faq = await this.faqRepo.createQueryBuilder('f')
      .where('(f.tenant_id IS NULL OR f.tenant_id = :tenantId)', { tenantId })
      .andWhere('f.status = :status', { status: HelpFaqStatus.ATIVO })
      .andWhere('(LOWER(f.pergunta) LIKE :like OR LOWER(f.resposta) LIKE :like)', { like })
      .orderBy('f.ordem', 'ASC')
      .getMany();
    return { articles, faq };
  }

  /* ────────────────────── App Motorista — interação ─────────────────────── */

  private async assertArticleVisible(articleId: string, tenantId: string): Promise<void> {
    const existe = await this.scopeArticles(tenantId).andWhere('a.id = :articleId', { articleId }).getOne();
    if (!existe) throw new NotFoundException('Artigo não encontrado');
  }

  async setFeedback(articleId: string, tenantId: string, motoristaId: string, util: boolean): Promise<void> {
    await this.assertArticleVisible(articleId, tenantId);
    const existente = await this.feedbackRepo.findOne({ where: { articleId, motoristaId } });
    if (existente && existente.util === util) return;
    if (existente) {
      await this.feedbackRepo.update(existente.id, { util });
      await this.articleRepo.increment({ id: articleId }, util ? 'utilCount' : 'naoUtilCount', 1);
      await this.articleRepo.decrement({ id: articleId }, util ? 'naoUtilCount' : 'utilCount', 1);
    } else {
      await this.feedbackRepo.save(this.feedbackRepo.create({ articleId, motoristaId, util }));
      await this.articleRepo.increment({ id: articleId }, util ? 'utilCount' : 'naoUtilCount', 1);
    }
  }

  async toggleFavorite(articleId: string, tenantId: string, motoristaId: string): Promise<{ favorito: boolean }> {
    await this.assertArticleVisible(articleId, tenantId);
    const existente = await this.favoriteRepo.findOne({ where: { articleId, motoristaId } });
    if (existente) {
      await this.favoriteRepo.delete(existente.id);
      return { favorito: false };
    }
    await this.favoriteRepo.save(this.favoriteRepo.create({ articleId, motoristaId }));
    return { favorito: true };
  }

  async listFavorites(motoristaId: string): Promise<HelpArticle[]> {
    const favoritos = await this.favoriteRepo.find({ where: { motoristaId }, order: { createdAt: 'DESC' } });
    if (!favoritos.length) return [];
    const ids = favoritos.map((f) => f.articleId);
    const artigos = await this.articleRepo.find({ where: { id: In(ids) } });
    const porId = new Map(artigos.map((a) => [a.id, a]));
    return ids.map((id) => porId.get(id)).filter((a): a is HelpArticle => !!a && a.status === HelpArticleStatus.PUBLICADO);
  }

  /* ────────────────────── App Passageiro — interação ───────────────────── */
  // Mesmas regras de negócio de cima (setFeedback/toggleFavorite/listFavorites/
  // getArticleForDriver) — só troca a coluna de ator (passageiroId em vez de
  // motoristaId). listCategoriesForDriver/listArticlesForDriver/popularForDriver/
  // listFaqForDriver/search são puramente tenant-scoped (sem ator nenhum) e já
  // são reaproveitadas como estão pelo controller do passageiro.

  async getArticleForPassenger(id: string, tenantId: string, passageiroId: string): Promise<HelpArticle & { favorito: boolean }> {
    const artigo = await this.scopeArticles(tenantId).andWhere('a.id = :id', { id }).getOne();
    if (!artigo) throw new NotFoundException('Artigo não encontrado');
    await this.articleRepo.increment({ id }, 'visualizacoesCount', 1);
    const favorito = !!(await this.favoriteRepo.findOne({ where: { articleId: id, passageiroId } }));
    return { ...artigo, visualizacoesCount: artigo.visualizacoesCount + 1, favorito };
  }

  async setFeedbackPassenger(articleId: string, tenantId: string, passageiroId: string, util: boolean): Promise<void> {
    await this.assertArticleVisible(articleId, tenantId);
    const existente = await this.feedbackRepo.findOne({ where: { articleId, passageiroId } });
    if (existente && existente.util === util) return;
    if (existente) {
      await this.feedbackRepo.update(existente.id, { util });
      await this.articleRepo.increment({ id: articleId }, util ? 'utilCount' : 'naoUtilCount', 1);
      await this.articleRepo.decrement({ id: articleId }, util ? 'naoUtilCount' : 'utilCount', 1);
    } else {
      await this.feedbackRepo.save(this.feedbackRepo.create({ articleId, passageiroId, util }));
      await this.articleRepo.increment({ id: articleId }, util ? 'utilCount' : 'naoUtilCount', 1);
    }
  }

  async toggleFavoritePassenger(articleId: string, tenantId: string, passageiroId: string): Promise<{ favorito: boolean }> {
    await this.assertArticleVisible(articleId, tenantId);
    const existente = await this.favoriteRepo.findOne({ where: { articleId, passageiroId } });
    if (existente) {
      await this.favoriteRepo.delete(existente.id);
      return { favorito: false };
    }
    await this.favoriteRepo.save(this.favoriteRepo.create({ articleId, passageiroId }));
    return { favorito: true };
  }

  async listFavoritesPassenger(passageiroId: string): Promise<HelpArticle[]> {
    const favoritos = await this.favoriteRepo.find({ where: { passageiroId }, order: { createdAt: 'DESC' } });
    if (!favoritos.length) return [];
    const ids = favoritos.map((f) => f.articleId);
    const artigos = await this.articleRepo.find({ where: { id: In(ids) } });
    const porId = new Map(artigos.map((a) => [a.id, a]));
    return ids.map((id) => porId.get(id)).filter((a): a is HelpArticle => !!a && a.status === HelpArticleStatus.PUBLICADO);
  }
}
