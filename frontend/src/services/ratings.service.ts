import api from "./api";

export interface Rating {
  id: string;
  rideId: string;
  tenantId: string;
  fromUserId: string;
  toUserId: string;
  target: "DRIVER" | "PASSENGER";
  score: number;
  comment: string | null;
  createdAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export async function listarAvaliacoes(params?: {
  tenantId?: string;
  target?: "DRIVER" | "PASSENGER";
  toUserId?: string;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<Rating>> {
  const { data } = await api.get("/ratings", { params });
  return data as PaginatedResponse<Rating>;
}

export async function mediaPorUsuario(userId: string, target: "DRIVER" | "PASSENGER"): Promise<number> {
  const { data } = await api.get(`/ratings/average/${userId}`, { params: { target } });
  return data.data?.average ?? 0;
}
