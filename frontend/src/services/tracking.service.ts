import api from "./api";

export interface DriverPosition {
  driverId: string;
  lat: number;
  lng: number;
  recordedAt: string;
  onlineSinceMinutes: number | null;
}

function toDriverPosition(row: any): DriverPosition {
  return { ...row, lat: Number(row.lat), lng: Number(row.lng) };
}

/** Motoristas com ping nas últimas 5 min — não distingue ONLINE de EM_CORRIDA
 *  (cruzar com corridas ativas pra isso). */
export async function listarMotoristasOnline(tenantId?: string): Promise<DriverPosition[]> {
  const { data } = await api.get("/tracking/drivers/online", { params: { tenantId } });
  return (data.data ?? []).map(toDriverPosition);
}

/** Última posição conhecida de cada motorista (ping nas últimas 24h) — para
 *  os mapas ao vivo, que também mostram quem ficou offline recentemente. */
export async function listarPosicoesMotoristas(tenantId?: string): Promise<DriverPosition[]> {
  const { data } = await api.get("/tracking/drivers/positions", { params: { tenantId } });
  return (data.data ?? []).map(toDriverPosition);
}
