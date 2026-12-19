import api from "./api";
import type { AcessoAppCredenciais } from "./acesso-app.types";

export type MotoristaStatus =
  | "PENDENTE"
  | "EM_ANALISE"
  | "DOCUMENTACAO_PENDENTE"
  | "AGUARDANDO_CORRECAO"
  | "ATIVO"
  | "REPROVADO"
  | "SUSPENSO"
  | "BLOQUEADO"
  | "INATIVO";

export type CnhCategoria = "A" | "B" | "AB" | "C" | "D" | "E";

export interface Motorista {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  phone?: string | null;
  cpf: string;
  birthDate?: string | null;
  cnhNumber?: string | null;
  cnhCategory?: CnhCategoria | null;
  cnhExpiry?: string | null;
  status: MotoristaStatus;
  profilePhotoUrl?: string | null;
  cnhFrontUrl?: string | null;
  cnhBackUrl?: string | null;
  addressProofUrl?: string | null;
  rating: number;
  totalRides: number;
  balance: number;
  pixKey?: string | null;
  pixKeyType?: string | null;
  bank?: string | null;
  agency?: string | null;
  account?: string | null;
  accountType?: string | null;
  suspensionReason?: string | null;
  address?: string | null;
  addressNumber?: string | null;
  addressComplement?: string | null;
  neighborhood?: string | null;
  country?: string | null;
  city?: string | null;
  state?: string | null;
  zipCode?: string | null;
  // Preenchidos só para motoristas vindos do autocadastro (app mobile) —
  // null para cadastros feitos pelo admin antes desse fluxo existir.
  userId?: string | null;
  billingPlanId?: string | null;
  contractId?: string | null;
  contractAcceptedAt?: string | null;
  contractAcceptedIp?: string | null;
  // Não persistido de forma confiável no backend atual (o endpoint existe,
  // mas a entidade não tem essa coluna) — tratado como overlay local no módulo.
  onlineStatus?: "ONLINE" | "OFFLINE" | "BUSY";
  enabledCategories?: Record<string, boolean> | null;
  lastRideAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface MotoristasStats {
  total: number;
  ativos: number;
  pendentes: number;
  suspensos: number;
  // GATE IA & INSIGHTS v2 — agregações reais em SQL (sem cap de linhas), ver
  // MotoristasService.getStats. Opcionais só porque outros consumidores mais
  // antigos de /motoristas/stats não os leem.
  inativos?: number;
  documentacaoVencendo?: { nome: string; detalhe: string }[];
  melhoresAvaliacoes?: { nome: string; rating: number }[];
}

function normalizeMotorista(raw: Motorista): Motorista {
  return {
    ...raw,
    rating: Number(raw.rating) || 0,
    totalRides: Number(raw.totalRides) || 0,
    balance: Number(raw.balance) || 0,
  };
}

export async function listarMotoristas(params?: {
  tenantId?: string;
  status?: MotoristaStatus;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<Motorista>> {
  const { data } = await api.get("/motoristas", { params });
  return { ...data, data: (data.data ?? []).map(normalizeMotorista) } as PaginatedResponse<Motorista>;
}

export async function buscarMotorista(id: string): Promise<Motorista> {
  const { data } = await api.get(`/motoristas/${id}`);
  return normalizeMotorista(data.data as Motorista);
}

export async function estatisticasMotoristas(tenantId?: string): Promise<MotoristasStats> {
  const { data } = await api.get("/motoristas/stats", { params: { tenantId } });
  return data.data as MotoristasStats;
}

// Cadastro manual já gera o login do app (senha temporária + troca obrigatória).
export async function criarMotorista(payload: Partial<Motorista> & { tenantId: string; name: string; email: string; cpf: string }): Promise<Motorista & { acessoApp?: AcessoAppCredenciais }> {
  const { data } = await api.post("/motoristas", payload);
  return { ...normalizeMotorista(data.data as Motorista), acessoApp: data.data?.acessoApp };
}

// Gera (ou redefine) o login do app — nova senha temporária, troca obrigatória no próximo acesso.
export async function gerarAcessoAppMotorista(id: string): Promise<AcessoAppCredenciais> {
  const { data } = await api.post(`/motoristas/${id}/acesso-app`);
  return data.data as AcessoAppCredenciais;
}

export async function atualizarMotorista(id: string, payload: Partial<Motorista>): Promise<Motorista> {
  const { data } = await api.patch(`/motoristas/${id}`, payload);
  return normalizeMotorista(data.data as Motorista);
}

export async function aprovarMotorista(id: string): Promise<Motorista> {
  const { data } = await api.patch(`/motoristas/${id}/approve`);
  return normalizeMotorista(data.data as Motorista);
}

export async function ativarMotorista(id: string): Promise<Motorista> {
  const { data } = await api.patch(`/motoristas/${id}/activate`);
  return normalizeMotorista(data.data as Motorista);
}

export async function suspenderMotorista(id: string, reason: string): Promise<Motorista> {
  const { data } = await api.patch(`/motoristas/${id}/suspend`, { reason });
  return normalizeMotorista(data.data as Motorista);
}

export async function bloquearMotorista(id: string, reason: string): Promise<Motorista> {
  const { data } = await api.patch(`/motoristas/${id}/block`, { reason });
  return normalizeMotorista(data.data as Motorista);
}

export async function removerMotorista(id: string): Promise<void> {
  await api.delete(`/motoristas/${id}`);
}

export async function iniciarAnaliseMotorista(id: string): Promise<Motorista> {
  const { data } = await api.post(`/motoristas/${id}/iniciar-analise`);
  return normalizeMotorista(data.data as Motorista);
}

export async function enviarMensagemMotorista(id: string, assunto: string, mensagem: string): Promise<Motorista> {
  const { data } = await api.post(`/motoristas/${id}/mensagem`, { assunto, mensagem });
  return normalizeMotorista(data.data as Motorista);
}

export async function reprovarCadastroMotorista(id: string, motivo: string, observacao?: string): Promise<Motorista> {
  const { data } = await api.patch(`/motoristas/${id}/reprovar-cadastro`, { motivo, observacao });
  return normalizeMotorista(data.data as Motorista);
}

// Serviços Personalizados selecionados pelo motorista na Etapa 05 do wizard
// de autocadastro (app mobile) — vem do mesmo catálogo real que a franquia
// cadastra em Serviços Personalizados (backend/src/custom-services), nunca
// um catálogo fixo.
export interface ServicoPersonalizadoMotorista {
  id: string;
  nome: string;
  descricao: string | null;
  icone: string;
  cor: string;
}

export async function buscarServicosPersonalizadosMotorista(id: string): Promise<ServicoPersonalizadoMotorista[]> {
  const { data } = await api.get(`/motoristas/${id}/servicos-personalizados`);
  return data.data;
}
