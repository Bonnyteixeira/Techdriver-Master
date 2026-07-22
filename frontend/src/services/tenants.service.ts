import api from "./api";

export type TenantStatus = "PENDENTE" | "EM_ANALISE" | "ATIVO" | "SUSPENSO" | "BLOQUEADO" | "ENCERRADO";
export type TenantType = "PROPRIA" | "FRANQUIA" | "WHITE_LABEL";

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  status: TenantStatus;
  tenantType?: TenantType;
  city?: string | null;
  state?: string | null;
  createdAt?: string;
}

export async function listarTenants(params?: { status?: TenantStatus; limit?: number }): Promise<Tenant[]> {
  const { data } = await api.get("/tenants", { params: { limit: 100, ...params } });
  return (data.data ?? []) as Tenant[];
}
