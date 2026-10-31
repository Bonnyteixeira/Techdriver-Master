import api from "./api";
import { PermissoesState } from "../lib/modulosPermissao";

export type UserRole =
  | "MASTER_ADMIN" | "SUPER_ADMIN" | "FINANCIAL_ADMIN" | "SUPPORT_ADMIN" | "AUDITOR_ADMIN"
  | "TENANT_ADMIN" | "MANAGER" | "FRANCHISEE" | "ATTENDANT" | "DRIVER" | "PASSENGER";

export type UserStatus = "ATIVO" | "INATIVO" | "BLOQUEADO" | "PENDENTE";

export const ROLES_ADMINISTRATIVOS: { value: UserRole; label: string }[] = [
  { value: "MASTER_ADMIN", label: "Admin Master" },
  { value: "SUPER_ADMIN", label: "Super Admin" },
  { value: "FINANCIAL_ADMIN", label: "Admin Financeiro" },
  { value: "SUPPORT_ADMIN", label: "Admin Suporte" },
  { value: "AUDITOR_ADMIN", label: "Admin Auditoria" },
  { value: "TENANT_ADMIN", label: "Admin da Franquia" },
  { value: "MANAGER", label: "Gerente" },
  { value: "ATTENDANT", label: "Operador da Central de Atendimento" },
];

export interface AdminUser {
  id: string;
  tenantId: string | null;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  status: UserStatus;
  lastLoginAt: string | null;
  mfaEnabled: boolean;
  cargoId: string | null;
  permissoes: PermissoesState | null;
  createdAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export async function listarUsuarios(params?: {
  tenantId?: string;
  role?: UserRole;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<AdminUser>> {
  const { data } = await api.get("/users", { params });
  return data as PaginatedResponse<AdminUser>;
}

export async function buscarUsuario(id: string): Promise<AdminUser> {
  const { data } = await api.get(`/users/${id}`);
  return data.data as AdminUser;
}

export async function criarUsuario(payload: {
  name: string; email: string; phone?: string; password: string; role: UserRole; tenantId?: string;
  cargoId?: string; permissoes?: PermissoesState;
}): Promise<AdminUser> {
  const { data } = await api.post("/users", payload);
  return data.data as AdminUser;
}

export async function atualizarUsuario(id: string, payload: Partial<{
  name: string; email: string; phone: string; role: UserRole; status: UserStatus; tenantId: string;
  cargoId: string | null; permissoes: PermissoesState | null;
}>): Promise<AdminUser> {
  const { data } = await api.patch(`/users/${id}`, payload);
  return data.data as AdminUser;
}

export async function removerUsuario(id: string): Promise<void> {
  await api.delete(`/users/${id}`);
}

/* ─── Foto de perfil do usuário logado (card do cabeçalho) ─────────────── */

/** Bytes da foto via cliente da API (renova a sessão vencida). `versao` (avatarAtualizadoEm) fura o cache quando a foto muda. */
export async function baixarMeuAvatar(versao: string): Promise<Blob> {
  const { data } = await api.get<Blob>("/users/me/avatar", { params: { v: versao }, responseType: "blob" });
  return data;
}

export async function enviarMeuAvatar(dataUrl: string, nome?: string): Promise<{ avatarAtualizadoEm: string | null }> {
  const { data } = await api.put("/users/me/avatar", { dataUrl, nome });
  return data.data;
}

export async function removerMeuAvatar(): Promise<{ avatarAtualizadoEm: string | null }> {
  const { data } = await api.delete("/users/me/avatar");
  return data.data;
}
