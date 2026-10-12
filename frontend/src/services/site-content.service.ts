import api from './api';

// Site Institucional (Painel Master). Fonte única da estrutura: backend
// site-content.secoes.ts — o painel monta os formulários a partir do schema
// que a API devolve, sem nenhuma seção escrita à mão aqui.

export type TipoCampo = 'texto' | 'textoLongo' | 'numero' | 'booleano' | 'imagem' | 'link' | 'icone' | 'opcao' | 'lista';

export interface CampoSchema {
  chave: string;
  rotulo: string;
  tipo: TipoCampo;
  ajuda?: string;
  max?: number;
  campos?: CampoSchema[];
  itemRotulo?: string;
  minItens?: number;
  maxItens?: number;
  opcional?: boolean;
  opcoes?: { valor: string; rotulo: string }[];
}

export type PaginaId =
  | 'global' | 'inicio' | 'franquias' | 'white-label' | 'solucoes'
  | 'sistema' | 'funcionalidades' | 'motorista' | 'contato';

export interface SecaoSchema {
  chave: string;
  pagina: PaginaId;
  nome: string;
  descricao?: string;
  ocultavel?: boolean;
  campos: CampoSchema[];
  padrao: Record<string, unknown>;
}

export interface SiteSchema {
  paginas: { id: PaginaId; nome: string; rota: string | null }[];
  secoes: SecaoSchema[];
  icones: string[];
  linksInternos: { valor: string; rotulo: string }[];
}

export interface EstadoSecao {
  chave: string;
  conteudo: Record<string, unknown>;
  publicado: Record<string, unknown>;
  temRascunho: boolean;
  rascunhoAtualizadoEm: string | null;
  rascunhoAtualizadoPor: string | null;
  publicadoEm: string | null;
}

export interface SiteVersao {
  id: string;
  numero: number;
  chaves: string[];
  autorId: string | null;
  autorNome: string | null;
  createdAt: string;
}

export interface SiteMidia {
  id: string;
  nome: string;
  mime: string;
  tamanho: number;
  url: string;
  enviadoPor: string | null;
  createdAt: string;
}

export type SiteLeadTipo = 'CONTATO' | 'FRANQUIA';
export type SiteLeadStatus = 'NOVO' | 'EM_CONTATO' | 'CONVERTIDO' | 'ARQUIVADO';

export interface SiteLead {
  id: string;
  tipo: SiteLeadTipo;
  nome: string;
  email: string | null;
  telefone: string | null;
  cidade: string | null;
  estado: string | null;
  interesse: string | null;
  cidadeInteresse: string | null;
  estadoInteresse: string | null;
  mensagem: string | null;
  dados: Record<string, string> | null;
  pagina: string | null;
  status: SiteLeadStatus;
  lido: boolean;
  createdAt: string;
}

export const STATUS_LEAD: { valor: SiteLeadStatus; rotulo: string; cor: string }[] = [
  { valor: 'NOVO', rotulo: 'Novo', cor: '#3C82FF' },
  { valor: 'EM_CONTATO', rotulo: 'Em contato', cor: '#F59E0B' },
  { valor: 'CONVERTIDO', rotulo: 'Convertido', cor: '#00C896' },
  { valor: 'ARQUIVADO', rotulo: 'Arquivado', cor: '#737373' },
];

export const siteContentService = {
  async schema(): Promise<SiteSchema> {
    const { data } = await api.get('/site-content/schema');
    return data.data;
  },

  async listar(): Promise<EstadoSecao[]> {
    const { data } = await api.get('/site-content');
    return data.data ?? [];
  },

  async salvarRascunho(chave: string, conteudo: Record<string, unknown>): Promise<EstadoSecao> {
    const { data } = await api.put(`/site-content/secoes/${encodeURIComponent(chave)}`, { conteudo });
    return data.data;
  },

  async descartarRascunho(chave: string): Promise<void> {
    await api.delete(`/site-content/secoes/${encodeURIComponent(chave)}/rascunho`);
  },

  async publicar(chaves?: string[]): Promise<{ numero: number; chaves: string[] } | null> {
    const { data } = await api.post('/site-content/publicar', chaves ? { chaves } : {});
    return data.data;
  },

  async versoes(): Promise<SiteVersao[]> {
    const { data } = await api.get('/site-content/versoes');
    return data.data ?? [];
  },

  async restaurarVersao(id: string): Promise<{ secoesAlteradas: string[] }> {
    const { data } = await api.post(`/site-content/versoes/${id}/restaurar`);
    return data.data;
  },

  async listarMidia(): Promise<SiteMidia[]> {
    const { data } = await api.get('/site-content/midia');
    return data.data ?? [];
  },

  async enviarMidia(dataUrl: string, nome: string): Promise<SiteMidia> {
    const { data } = await api.post('/site-content/midia', { dataUrl, nome });
    return data.data;
  },

  async removerMidia(id: string): Promise<void> {
    await api.delete(`/site-content/midia/${id}`);
  },

  async listarLeads(filtros: { tipo?: SiteLeadTipo; status?: SiteLeadStatus } = {}): Promise<SiteLead[]> {
    const { data } = await api.get('/site-content/leads', { params: filtros });
    return data.data ?? [];
  },

  async resumoLeads(): Promise<{ total: number; naoLidos: number }> {
    const { data } = await api.get('/site-content/leads/resumo');
    return data.data;
  },

  async atualizarLead(id: string, patch: { status?: SiteLeadStatus; lido?: boolean }): Promise<SiteLead> {
    const { data } = await api.patch(`/site-content/leads/${id}`, patch);
    return data.data;
  },

  async removerLead(id: string): Promise<void> {
    await api.delete(`/site-content/leads/${id}`);
  },
};

/** Mensagem legível de um erro da API (inclui a lista de erros de validação do conteúdo). */
export function mensagemDeErro(e: unknown): string {
  const resp = (e as { response?: { data?: { message?: unknown; errors?: string[] } } })?.response?.data;
  if (resp?.errors?.length) return resp.errors.slice(0, 5).join(' • ');
  if (typeof resp?.message === 'string') return resp.message;
  if (Array.isArray(resp?.message)) return resp.message.join(' • ');
  return 'Não foi possível concluir. Tente novamente.';
}
