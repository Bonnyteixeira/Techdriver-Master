import api from "./api";
import { PermissoesState } from "../lib/modulosPermissao";

export type NivelHierarquico = "Estrategico" | "Tatico" | "Operacional";
export const NIVEIS_HIERARQUICOS: NivelHierarquico[] = ["Estrategico", "Tatico", "Operacional"];

export interface AdminCargo {
  id: string;
  tenantId: string;
  nome: string;
  descricao: string | null;
  nivelHierarquico: NivelHierarquico;
  permissoesPadrao: PermissoesState;
  createdAt: string;
  updatedAt: string;
}

export async function listarCargos(tenantId?: string): Promise<AdminCargo[]> {
  const { data } = await api.get("/admin-cargos", { params: { tenantId } });
  return data.data ?? [];
}

export async function buscarCargo(id: string): Promise<AdminCargo> {
  const { data } = await api.get(`/admin-cargos/${id}`);
  return data.data;
}

export async function criarCargo(tenantId: string, payload: {
  nome: string; descricao?: string; nivelHierarquico: NivelHierarquico; permissoesPadrao: PermissoesState;
}): Promise<AdminCargo> {
  const { data } = await api.post(`/admin-cargos/${tenantId}`, payload);
  return data.data;
}

export async function atualizarCargo(id: string, payload: {
  nome: string; descricao?: string; nivelHierarquico: NivelHierarquico; permissoesPadrao: PermissoesState;
}): Promise<AdminCargo> {
  const { data } = await api.patch(`/admin-cargos/${id}`, payload);
  return data.data;
}

export async function duplicarCargo(id: string): Promise<AdminCargo> {
  const { data } = await api.post(`/admin-cargos/${id}/duplicate`);
  return data.data;
}

export async function removerCargo(id: string): Promise<void> {
  await api.delete(`/admin-cargos/${id}`);
}
