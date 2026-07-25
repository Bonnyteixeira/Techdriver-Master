import api from "./api";

export interface AuditLogEntry {
  id: string;
  tenantId?: string | null;
  userId?: string | null;
  action: string;
  resource?: string | null;
  resourceId?: string | null;
  ip?: string | null;
  createdAt: string;
}

export interface ListAuditLogsParams {
  tenantId?: string;
  resource?: string;
  userId?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedAuditLogs {
  success: boolean;
  data: AuditLogEntry[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export async function listAuditLogs(params: ListAuditLogsParams): Promise<PaginatedAuditLogs> {
  const { data } = await api.get("/audit-logs", { params });
  return data as PaginatedAuditLogs;
}
