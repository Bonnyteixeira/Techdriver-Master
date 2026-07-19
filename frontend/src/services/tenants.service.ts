import api from "./api";

export type TenantStatus = "PENDENTE" | "EM_ANALISE" | "ATIVO" | "SUSPENSO" | "BLOQUEADO" | "ENCERRADO";

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  status: TenantStatus;
}

export async function listarTenants(params?: { status?: TenantStatus; limit?: number }): Promise<Tenant[]> {
  const { data } = await api.get("/tenants", { params: { limit: 100, ...params } });
  return (data.data ?? []) as Tenant[];
}
