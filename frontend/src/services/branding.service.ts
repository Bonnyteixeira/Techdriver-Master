import api from './api';

export type TenantTypeMarca = 'PROPRIA' | 'FRANQUIA' | 'WHITE_LABEL';

export interface Branding {
  tenantId: string;
  tenantName: string;
  tenantType: TenantTypeMarca;
  /** Minha Marca é exclusiva de operações White Label. */
  whiteLabel: boolean;
  appName: string | null;
  logoUrl: string | null;
  iconUrl: string | null;
  splashUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string | null;
  fontFamily: string;
  /** White Label: o Painel dos usuários da operação também usa esta marca. */
  painelUsaMarca: boolean;
  slug: string;
}

/** Campos editáveis; `null` remove uma imagem (string vazia é recusada pela regra de URL segura). */
export interface UpdateBrandingPayload {
  appName?: string;
  logoUrl?: string | null;
  iconUrl?: string | null;
  splashUrl?: string | null;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  fontFamily?: string;
  painelUsaMarca?: boolean;
}

export type TipoImagemMarca = 'LOGO' | 'ICONE' | 'SPLASH';

export interface ImagemMarcaEnviada {
  id: string;
  tipo: TipoImagemMarca;
  nome: string;
  mime: string;
  tamanho: number;
  /** Caminho público curto (/api/v1/branding/public/assets/:id) para gravar no campo da marca. */
  url: string;
}

export interface HistoricoMarcaItem {
  id: string;
  em: string;
  autor: string | null;
  camposAlterados: string[];
  diff: Record<string, { de: unknown; para: unknown }>;
}

// Mesmo conjunto validado no backend (UpdateBrandingDto.FONTES_HOMOLOGADAS).
export const FONTES_HOMOLOGADAS = ['Inter', 'Roboto', 'Poppins', 'Nunito', 'Lato'] as const;

/**
 * `tenantId` ausente = a própria operação do usuário (GET/PATCH /branding);
 * presente = a Matriz operando uma operação White Label (/master/tenants/:id/branding).
 */
const base = (tenantId?: string) => (tenantId ? `/master/tenants/${tenantId}/branding` : '/branding');

export const brandingService = {
  async getOwn(): Promise<Branding> {
    const { data } = await api.get('/branding');
    return data.data;
  },

  async update(payload: UpdateBrandingPayload): Promise<Branding> {
    const { data } = await api.patch('/branding', payload);
    return data.data;
  },

  async obter(tenantId?: string): Promise<Branding> {
    const { data } = await api.get(base(tenantId));
    return data.data;
  },

  async salvar(payload: UpdateBrandingPayload, tenantId?: string): Promise<Branding> {
    const { data } = await api.patch(base(tenantId), payload);
    return data.data;
  },

  async enviarImagem(tipo: TipoImagemMarca, dataUrl: string, nome: string, tenantId?: string): Promise<ImagemMarcaEnviada> {
    const { data } = await api.post(`${base(tenantId)}/assets`, { tipo, dataUrl, nome });
    return data.data;
  },

  async historico(tenantId?: string): Promise<HistoricoMarcaItem[]> {
    const { data } = await api.get(`${base(tenantId)}/historico`);
    return data.data ?? [];
  },
};
