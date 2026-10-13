import api from "./api";

export type VeiculoStatus = "ATIVO" | "INATIVO" | "EM_MANUTENCAO" | "BLOQUEADO";
export type VeiculoCategoria = "ECONOMICO" | "CONFORTO" | "PREMIUM" | "SUV" | "VAN" | "MOTO";

export interface Veiculo {
  id: string;
  tenantId: string;
  motoristaId?: string | null;
  placa: string;
  marca: string;
  modelo: string;
  ano: number;
  cor: string;
  renavam?: string | null;
  chassi?: string | null;
  categoria: VeiculoCategoria;
  // Categoria dinâmica real escolhida no autocadastro (ServiceCategory.id) —
  // `categoria` acima é só o enum fixo legado, mantido por compatibilidade.
  serviceCategoryId?: string | null;
  /** Carroceria real (SEDAN/SUV/…), distinta da faixa comercial `categoria`; null = não informada. */
  carroceria?: "SEDAN" | "SUV" | "MINIVAN" | "UTILITARIO" | "MOTO" | "COMPACTO" | null;
  status: VeiculoStatus;
  fotoUrl?: string | null;
  crlvUrl?: string | null;
  vistoriaUrl?: string | null;
  vistoriaExpiry?: string | null;
  seguroExpiry?: string | null;
  blockReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface VeiculosStats {
  total: number;
  ativos: number;
  inativos: number;
  bloqueados: number;
}

export async function listarVeiculos(params?: {
  tenantId?: string;
  motoristaId?: string;
  categoria?: VeiculoCategoria;
  status?: VeiculoStatus;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<Veiculo>> {
  const { data } = await api.get("/veiculos", { params });
  return data as PaginatedResponse<Veiculo>;
}

export async function buscarVeiculo(id: string): Promise<Veiculo> {
  const { data } = await api.get(`/veiculos/${id}`);
  return data.data as Veiculo;
}

export async function estatisticasVeiculos(tenantId?: string): Promise<VeiculosStats> {
  const { data } = await api.get("/veiculos/stats", { params: { tenantId } });
  return data.data as VeiculosStats;
}

export async function criarVeiculo(payload: Partial<Veiculo> & { tenantId: string; placa: string; marca: string; modelo: string; ano: number; cor: string; categoria: VeiculoCategoria }): Promise<Veiculo> {
  const { data } = await api.post("/veiculos", payload);
  return data.data as Veiculo;
}

// Hardening V-02: PATCH /veiculos/:id só edita cadastro. tenantId/status/
// motoristaId NÃO passam por aqui — status tem activate/manutencao/block,
// e motorista tem PATCH /veiculos/:id/vincular/:motoristaId.
// fotoUrl: null remove a foto principal (undefined = não mexe).
export async function atualizarVeiculo(id: string, payload: Partial<Pick<Veiculo,
  "placa" | "renavam" | "chassi" | "marca" | "modelo" | "ano" | "cor" | "categoria" | "serviceCategoryId" | "fotoUrl" | "crlvUrl" | "vistoriaUrl">>): Promise<Veiculo> {
  const { data } = await api.patch(`/veiculos/${id}`, payload);
  return data.data as Veiculo;
}

export async function ativarVeiculo(id: string): Promise<Veiculo> {
  const { data } = await api.patch(`/veiculos/${id}/activate`);
  return data.data as Veiculo;
}

export async function colocarEmManutencao(id: string): Promise<Veiculo> {
  const { data } = await api.patch(`/veiculos/${id}/manutencao`);
  return data.data as Veiculo;
}

export async function bloquearVeiculo(id: string, reason: string): Promise<Veiculo> {
  const { data } = await api.patch(`/veiculos/${id}/block`, { reason });
  return data.data as Veiculo;
}

export async function vincularMotorista(id: string, motoristaId: string): Promise<Veiculo> {
  const { data } = await api.patch(`/veiculos/${id}/vincular/${motoristaId}`);
  return data.data as Veiculo;
}

export async function removerVeiculo(id: string): Promise<void> {
  await api.delete(`/veiculos/${id}`);
}

/* ─── Fotos do veículo ──────────────────────────────────────────────────
   Uma por posição. As posições (quantidade, nomes e ordem) são configuração
   da plataforma — backend `veiculos/fotos-posicoes.config.ts`, servida em
   GET /veiculos/fotos/posicoes. A posição `principal` é a foto `fotoUrl`. */

/** Código de posição (ex.: "TRASEIRA") — vem da configuração, não é fixo no painel. */
export type TipoFotoVeiculo = string;

export interface PosicaoFotoVeiculo {
  tipo: TipoFotoVeiculo;
  rotulo: string;
  principal?: boolean;
}

export async function listarPosicoesFotoVeiculo(): Promise<PosicaoFotoVeiculo[]> {
  const { data } = await api.get("/veiculos/fotos/posicoes");
  return data.data as PosicaoFotoVeiculo[];
}

export interface VeiculoFotoResumo {
  id: string;
  tipo: TipoFotoVeiculo;
  nome: string;
  mime: string;
  tamanho: number;
  atualizadaEm: string;
}

export async function listarFotosVeiculo(id: string): Promise<VeiculoFotoResumo[]> {
  const { data } = await api.get(`/veiculos/${id}/fotos`);
  return data.data as VeiculoFotoResumo[];
}

export async function enviarFotoVeiculo(id: string, tipo: TipoFotoVeiculo, dataUrl: string, nome?: string): Promise<VeiculoFotoResumo> {
  const { data } = await api.put(`/veiculos/${id}/fotos/${tipo}`, { dataUrl, nome });
  return data.data as VeiculoFotoResumo;
}

export async function removerFotoVeiculo(id: string, tipo: TipoFotoVeiculo): Promise<void> {
  await api.delete(`/veiculos/${id}/fotos/${tipo}`);
}

/** A rota do arquivo é autenticada (<img src> não manda o token): baixa como blob e devolve um object URL. */
export async function baixarFotoVeiculo(id: string, fotoId: string): Promise<string> {
  const { data } = await api.get(`/veiculos/${id}/fotos/${fotoId}/arquivo`, { responseType: "blob" });
  return URL.createObjectURL(data as Blob);
}
