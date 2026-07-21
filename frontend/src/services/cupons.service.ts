import api from './api';

export type TipoDesconto = 'PERCENTUAL' | 'VALOR_FIXO';
export type CupomStatus  = 'ATIVO' | 'INATIVO' | 'EXPIRADO';

export interface Cupom {
  id: string;
  tenantId: string | null;
  codigo: string;
  descricao: string | null;
  tipoDesconto: TipoDesconto;
  valorDesconto: number;
  valorMinimoCorrida: number;
  limiteUsoTotal: number | null;
  limiteUsoPorUsuario: number;
  totalUsado: number;
  validoDe: string | null;
  validoAte: string | null;
  cidadeId: string | null;
  categoriaId: string | null;
  status: CupomStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CuponsMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CuponsListResult {
  data: Cupom[];
  meta: CuponsMeta;
}

export interface CreateCupomPayload {
  codigo: string;
  descricao?: string;
  tipoDesconto: TipoDesconto;
  valorDesconto: number;
  valorMinimoCorrida?: number;
  limiteUsoTotal?: number;
  limiteUsoPorUsuario?: number;
  validoDe?: string;
  validoAte?: string;
  tenantId?: string;
}

export async function listarCupons(params?: {
  tenantId?: string;
  status?: CupomStatus;
  page?: number;
  limit?: number;
}): Promise<CuponsListResult> {
  const res = await api.get('/cupons', { params });
  return { data: res.data.data, meta: res.data.meta };
}

export async function criarCupom(payload: CreateCupomPayload): Promise<Cupom> {
  const res = await api.post('/cupons', payload);
  return res.data.data;
}

export async function atualizarCupom(id: string, payload: Partial<CreateCupomPayload>): Promise<Cupom> {
  const res = await api.patch(`/cupons/${id}`, payload);
  return res.data.data;
}

export async function ativarCupom(id: string): Promise<Cupom> {
  const res = await api.patch(`/cupons/${id}/ativar`);
  return res.data.data;
}

export async function desativarCupom(id: string): Promise<Cupom> {
  const res = await api.patch(`/cupons/${id}/desativar`);
  return res.data.data;
}

export async function removerCupom(id: string): Promise<void> {
  await api.delete(`/cupons/${id}`);
}
