import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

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
// buscado). Sem TTL: em vez de expirar e mostrar tela vazia sem internet, o
// cache só é sobrescrito quando uma busca de rede tem sucesso — sempre serve
// o último conteúdo bom conhecido enquanto não há um mais novo.
const CACHE_PREFIX = '@techdriver/help-cache/';

async function withCache<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  try {
    const data = await fetcher();
    AsyncStorage.setItem(CACHE_PREFIX + key, JSON.stringify(data)).catch(() => {});
    return data;
  } catch (err) {
    const cached = await AsyncStorage.getItem(CACHE_PREFIX + key);
    if (cached) return JSON.parse(cached) as T;
    throw err;
  }
}

export const helpService = {
  async listCategories(): Promise<HelpCategory[]> {
    return withCache('categories', async () => {
      const { data } = await api.get(Endpoints.HELP_CATEGORIES);
      return data.data as HelpCategory[];
    });
  },

  async listArticles(params?: { categoriaId?: string; destaque?: boolean }): Promise<HelpArticle[]> {
    const key = `articles:${params?.categoriaId ?? ''}:${params?.destaque ?? ''}`;
    return withCache(key, async () => {
      const { data } = await api.get(Endpoints.HELP_ARTICLES, { params });
      return data.data as HelpArticle[];
    });
  },

  async popular(): Promise<HelpArticle[]> {
    return withCache('popular', async () => {
      const { data } = await api.get(Endpoints.HELP_ARTICLES_POPULAR);
      return data.data as HelpArticle[];
    });
  },

  async getArticle(id: string): Promise<HelpArticle> {
    return withCache(`article:${id}`, async () => {
      const { data } = await api.get(Endpoints.HELP_ARTICLE_BY_ID(id));
      return data.data as HelpArticle;
    });
  },

  async listFaq(categoriaId?: string): Promise<HelpFaqItem[]> {
    return withCache(`faq:${categoriaId ?? ''}`, async () => {
      const { data } = await api.get(Endpoints.HELP_FAQ, { params: categoriaId ? { categoriaId } : undefined });
      return data.data as HelpFaqItem[];
    });
  },

  async search(q: string): Promise<{ articles: HelpArticle[]; faq: HelpFaqItem[] }> {
    const { data } = await api.get(Endpoints.HELP_SEARCH, { params: { q } });
    return data.data;
  },

  async sendFeedback(articleId: string, util: boolean): Promise<void> {
    await api.post(Endpoints.HELP_ARTICLE_FEEDBACK(articleId), { util });
  },

  async toggleFavorite(articleId: string): Promise<{ favorito: boolean }> {
    const { data } = await api.post(Endpoints.HELP_ARTICLE_FAVORITE(articleId));
    return data.data;
  },

  async listFavorites(): Promise<HelpArticle[]> {
    return withCache('favorites', async () => {
      const { data } = await api.get(Endpoints.HELP_FAVORITES);
      return data.data as HelpArticle[];
    });
  },
};
