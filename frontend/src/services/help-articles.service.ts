import api from './api';

export type HelpArticleStatus = 'RASCUNHO' | 'PUBLICADO' | 'ARQUIVADO';
export type HelpFaqStatus = 'ATIVO' | 'INATIVO';

export interface HelpCategory {
  id: string;
  tenantId: string | null;
  nome: string;
  icone: string | null;
  ordem: number;
  ativo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HelpArticleAnexo { nome: string; url: string; }

export interface HelpArticle {
  id: string;
  tenantId: string | null;
  categoriaId: string | null;
  titulo: string;
  resumo: string | null;
  conteudo: string;
  tags: string[];
  status: HelpArticleStatus;
  destaque: boolean;
  ordem: number;
  imagens: string[];
  videoUrl: string | null;
  anexos: HelpArticleAnexo[];
  autor: string | null;
  visualizacoesCount: number;
  utilCount: number;
  naoUtilCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface HelpFaqItem {
  id: string;
  tenantId: string | null;
  categoriaId: string | null;
  pergunta: string;
  resposta: string;
  ordem: number;
  status: HelpFaqStatus;
  createdAt: string;
  updatedAt: string;
}

/* ─── Painel Master — administração (Central de Suporte → Central de Ajuda do Motorista) ─── */

export const helpArticlesAdminService = {
  async listCategories(tenantId?: string | null): Promise<HelpCategory[]> {
    const { data } = await api.get('/support/help/categories', tenantId ? { params: { tenantId } } : undefined);
    return data.data ?? [];
  },
  async createCategory(payload: { nome: string; icone?: string | null; ordem?: number }, tenantId?: string | null): Promise<HelpCategory> {
    const { data } = await api.post('/support/help/categories', payload, tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async updateCategory(id: string, payload: Partial<Pick<HelpCategory, 'nome' | 'icone' | 'ordem' | 'ativo'>>): Promise<HelpCategory> {
    const { data } = await api.patch(`/support/help/categories/${id}`, payload);
    return data.data;
  },
  async removeCategory(id: string): Promise<void> {
    await api.delete(`/support/help/categories/${id}`);
  },

  async listArticles(tenantId?: string | null): Promise<HelpArticle[]> {
    const { data } = await api.get('/support/help/articles', tenantId ? { params: { tenantId } } : undefined);
    return data.data ?? [];
  },
  async createArticle(payload: Partial<HelpArticle>, tenantId?: string | null): Promise<HelpArticle> {
    const { data } = await api.post('/support/help/articles', payload, tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async updateArticle(id: string, payload: Partial<HelpArticle>): Promise<HelpArticle> {
    const { data } = await api.patch(`/support/help/articles/${id}`, payload);
    return data.data;
  },
  async removeArticle(id: string): Promise<void> {
    await api.delete(`/support/help/articles/${id}`);
  },

  async listFaq(tenantId?: string | null): Promise<HelpFaqItem[]> {
    const { data } = await api.get('/support/help/faq', tenantId ? { params: { tenantId } } : undefined);
    return data.data ?? [];
  },
  async createFaq(payload: { categoriaId?: string | null; pergunta: string; resposta: string; ordem?: number }, tenantId?: string | null): Promise<HelpFaqItem> {
    const { data } = await api.post('/support/help/faq', payload, tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async updateFaq(id: string, payload: Partial<HelpFaqItem>): Promise<HelpFaqItem> {
    const { data } = await api.patch(`/support/help/faq/${id}`, payload);
    return data.data;
  },
  async removeFaq(id: string): Promise<void> {
    await api.delete(`/support/help/faq/${id}`);
  },
};
