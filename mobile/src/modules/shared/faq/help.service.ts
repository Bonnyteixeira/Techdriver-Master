import { api } from '@core/api/axios';
import { Endpoints, ActorBase } from '@core/api/endpoints';
import { createCache } from '@core/cache/withCache';

export interface HelpCategory {
  id: string;
  nome: string;
  icone: string | null;
  ordem: number;
}

export interface HelpArticleAnexo { nome: string; url: string; }

export interface HelpArticle {
  id: string;
  categoriaId: string | null;
  titulo: string;
  resumo: string | null;
  conteudo: string;
  tags: string[];
  destaque: boolean;
  imagens: string[];
  videoUrl: string | null;
  anexos: HelpArticleAnexo[];
  visualizacoesCount: number;
  utilCount: number;
  naoUtilCount: number;
  favorito?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HelpFaqItem {
  id: string;
  categoriaId: string | null;
  pergunta: string;
  resposta: string;
}

// Cache local (BR-FAQ-013 — tela funciona offline com o último conteúdo já
// buscado). Prefixo inclui `base` pra motorista e passageiro nunca dividirem
// o mesmo cache no mesmo aparelho (ex.: conta de teste alternando entre os
// dois perfis). Implementação real em @core/cache/withCache.ts.
const withCache = createCache('@techdriver/help-cache/');

// Central de Ajuda — tela compartilhada entre motorista e passageiro
// (FAQScreen/FavoritesScreen/ArticleDetailScreen). O backend tem um
// controller espelhado por perfil na mesma base de dados editorial
// (help-articles-driver.controller.ts / help-articles-passenger.controller.ts)
// — só o prefixo da rota muda, por isso a factory em vez de um objeto fixo.
export function createHelpService(base: ActorBase) {
  return {
    async listCategories(): Promise<HelpCategory[]> {
      return withCache(`${base}:categories`, async () => {
        const { data } = await api.get(Endpoints.HELP_CATEGORIES(base));
        return data.data as HelpCategory[];
      });
    },

    async listArticles(params?: { categoriaId?: string; destaque?: boolean }): Promise<HelpArticle[]> {
      const key = `${base}:articles:${params?.categoriaId ?? ''}:${params?.destaque ?? ''}`;
      return withCache(key, async () => {
        const { data } = await api.get(Endpoints.HELP_ARTICLES(base), { params });
        return data.data as HelpArticle[];
      });
    },

    async popular(): Promise<HelpArticle[]> {
      return withCache(`${base}:popular`, async () => {
        const { data } = await api.get(Endpoints.HELP_ARTICLES_POPULAR(base));
        return data.data as HelpArticle[];
      });
    },

    async getArticle(id: string): Promise<HelpArticle> {
      return withCache(`${base}:article:${id}`, async () => {
        const { data } = await api.get(Endpoints.HELP_ARTICLE_BY_ID(base, id));
        return data.data as HelpArticle;
      });
    },

    async listFaq(categoriaId?: string): Promise<HelpFaqItem[]> {
      return withCache(`${base}:faq:${categoriaId ?? ''}`, async () => {
        const { data } = await api.get(Endpoints.HELP_FAQ(base), { params: categoriaId ? { categoriaId } : undefined });
        return data.data as HelpFaqItem[];
      });
    },

    async search(q: string): Promise<{ articles: HelpArticle[]; faq: HelpFaqItem[] }> {
      const { data } = await api.get(Endpoints.HELP_SEARCH(base), { params: { q } });
      return data.data;
    },

    async sendFeedback(articleId: string, util: boolean): Promise<void> {
      await api.post(Endpoints.HELP_ARTICLE_FEEDBACK(base, articleId), { util });
    },

    async toggleFavorite(articleId: string): Promise<{ favorito: boolean }> {
      const { data } = await api.post(Endpoints.HELP_ARTICLE_FAVORITE(base, articleId));
      return data.data;
    },

    async listFavorites(): Promise<HelpArticle[]> {
      return withCache(`${base}:favorites`, async () => {
        const { data } = await api.get(Endpoints.HELP_FAVORITES(base));
        return data.data as HelpArticle[];
      });
    },
  };
}
