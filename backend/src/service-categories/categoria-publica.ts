import { ServiceCategory, ServiceType } from './entities/service-category.entity';
import { Role } from '../roles/roles.enum';

// P2-08 — o que os papéis do APP (passageiro/motorista) enxergam de uma
// categoria. Antes `GET /service-categories` devolvia a entidade inteira para
// o app: baseFare/pricePerKm/pricePerMinute/minimumFare/taxas de espera e
// cancelamento — a fórmula de preço da franquia exposta para qualquer
// passageiro, quando o app só precisa do rótulo/visual (o preço vem SEMPRE da
// estimativa do servidor, RN-041). Mesma ideia do C-07 na estimativa.
export const PAPEIS_APP: ReadonlySet<string> = new Set([Role.PASSENGER, Role.DRIVER]);

export interface CategoriaPublica {
  id: string;
  name: string;
  description: string | null;
  serviceType: ServiceType;
  vehicleType: string;
  iconUrl: string | null;
  imageUrl: string | null;
  mainImageUrl: string | null;
  galleryImages: string[] | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  maxWeightKg: number | null;
  allowsScheduling: boolean;
  allowsIntercity: boolean;
  // RN-077 — capacidade, bagagem e pet (null = não informado).
  maxPassengers: number | null;
  maxLuggage: number | null;
  allowsPets: boolean;
}

export function categoriaPublica(c: ServiceCategory): CategoriaPublica {
  return {
    id: c.id,
    name: c.name,
    description: c.description ?? null,
    serviceType: c.serviceType,
    vehicleType: c.vehicleType,
    iconUrl: c.iconUrl ?? null,
    imageUrl: c.imageUrl ?? null,
    mainImageUrl: c.mainImageUrl ?? null,
    galleryImages: c.galleryImages ?? null,
    primaryColor: c.primaryColor ?? null,
    secondaryColor: c.secondaryColor ?? null,
    maxWeightKg: c.maxWeightKg != null ? Number(c.maxWeightKg) : null,
    allowsScheduling: !!c.allowsScheduling,
    allowsIntercity: !!c.allowsIntercity,
    maxPassengers: c.maxPassengers ?? null,
    maxLuggage: c.maxLuggage ?? null,
    allowsPets: !!c.allowsPets,
  };
}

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
