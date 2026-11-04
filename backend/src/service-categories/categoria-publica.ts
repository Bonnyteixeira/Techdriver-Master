import { ServiceType } from './entities/service-category.entity';

/**
 * F2-06 — `?serviceType=PASSENGER,MOTOTAXI` (lista separada por vírgula).
 * Valor fora do enum é ignorado (não vira 400 nem filtro vazio silencioso
 * por erro de digitação de um tipo válido). Sem parâmetro → sem filtro.
 */
export function parseServiceTypes(raw?: string): ServiceType[] | null {
  if (!raw) return null;
  const validos = new Set(Object.values(ServiceType) as string[]);
  const tipos = raw.split(',').map((t) => t.trim().toUpperCase()).filter((t) => validos.has(t)) as ServiceType[];
  return tipos.length ? tipos : null;
}
