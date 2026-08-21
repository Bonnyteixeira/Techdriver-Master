import api from './api';

// Conteúdo institucional exibido na tela "Sobre o TechDriver" do app do
// motorista. Fonte única: backend/src/company — o app não tem nenhum desses
// textos fixos no código (BR-ABOUT-002).

export interface CompanyListItem {
  titulo: string;
  icone?: string | null;
  descricao?: string | null;
}

export interface CompanyProfile {
  id: string;
  tenantId: string | null;
  descricao: string | null;
  missao: string | null;
  tecnologiaItens: CompanyListItem[] | null;
  segurancaItens: CompanyListItem[] | null;
  certificacoes: CompanyListItem[] | null;
  licenciamentoTexto: string | null;
  copyrightTexto: string | null;
  contatoTelefone: string | null;
  contatoWhatsapp: string | null;
  contatoEmail: string | null;
  contatoWebsite: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SocialNetwork = "INSTAGRAM" | "FACEBOOK" | "LINKEDIN" | "YOUTUBE" | "TIKTOK";

export interface CompanySocialLink {
  id: string;
  tenantId: string | null;
  rede: SocialNetwork;
  url: string;
  ativo: boolean;
  ordem: number;
}

export type AppPlatform = "ANDROID" | "IOS";

export interface AppVersion {
  id: string;
  plataforma: AppPlatform;
  versao: string;
  build: string;
  dataLancamento: string;
  notas: string | null;
}

/** Ícones que o app sabe desenhar (ver mobile AboutIcon.tsx). Chave fora desta
 *  lista continua funcionando — o app cai num marcador neutro —, mas o seletor
 *  do painel só oferece as que têm desenho próprio. */
export const ICONES_TECNOLOGIA = [
  { valor: "realtime", rotulo: "Tempo real" },
  { valor: "location", rotulo: "Localização" },
  { valor: "network", rotulo: "Rede / multi-tenant" },
  { valor: "payment", rotulo: "Pagamentos" },
  { valor: "shield", rotulo: "Escudo" },
  { valor: "insights", rotulo: "Dados / insights" },
] as const;

export const ICONES_SEGURANCA = [
  { valor: "monitor", rotulo: "Monitoramento" },
  { valor: "operations", rotulo: "Central operacional" },
  { valor: "documents", rotulo: "Documentos" },
  { valor: "sos", rotulo: "SOS" },
  { valor: "privacy", rotulo: "Privacidade" },
  { valor: "audit", rotulo: "Auditoria" },
] as const;

export const REDES_SOCIAIS: { valor: SocialNetwork; rotulo: string }[] = [
  { valor: "INSTAGRAM", rotulo: "Instagram" },
  { valor: "FACEBOOK", rotulo: "Facebook" },
  { valor: "LINKEDIN", rotulo: "LinkedIn" },
  { valor: "YOUTUBE", rotulo: "YouTube" },
  { valor: "TIKTOK", rotulo: "TikTok" },
];

export type UpsertCompanyProfilePayload = Partial<
  Omit<CompanyProfile, "id" | "createdAt" | "updatedAt" | "tenantId">
> & { tenantId?: string };

export const companyService = {
  async getProfile(tenantId?: string): Promise<CompanyProfile | null> {
    const { data } = await api.get("/company/profile", { params: tenantId ? { tenantId } : undefined });
    return data.data ?? null;
  },

  async saveProfile(payload: UpsertCompanyProfilePayload): Promise<CompanyProfile> {
    const { data } = await api.post("/company/profile", payload);
    return data.data;
  },

  async listSocialLinks(tenantId?: string): Promise<CompanySocialLink[]> {
    const { data } = await api.get("/company/social-links", { params: tenantId ? { tenantId } : undefined });
    return data.data ?? [];
  },

  async saveSocialLink(payload: { tenantId?: string; rede: SocialNetwork; url: string; ativo?: boolean; ordem?: number }): Promise<CompanySocialLink> {
    const { data } = await api.post("/company/social-links", payload);
    return data.data;
  },

  async removeSocialLink(id: string): Promise<void> {
    await api.delete(`/company/social-links/${id}`);
  },

  async listVersions(plataforma?: AppPlatform): Promise<AppVersion[]> {
    const { data } = await api.get("/company/app-versions", { params: plataforma ? { plataforma } : undefined });
    return data.data ?? [];
  },

  async saveVersion(payload: { plataforma: AppPlatform; versao: string; build: string; dataLancamento: string; notas?: string }): Promise<AppVersion> {
    const { data } = await api.post("/company/app-versions", payload);
    return data.data;
  },

  async removeVersion(id: string): Promise<void> {
    await api.delete(`/company/app-versions/${id}`);
  },
};
