// Tabela de coordenadas aproximadas das cidades onde a rede TechDriver opera.
// Usada para centralizar mapas/formulários quando só se conhece a cidade (ex.:
// EnderecoCard, endereço sem geocodificação ainda) — posição de motorista em
// tempo real vem de backend/src/tracking (GPS real do app mobile), não daqui.

export interface LatLng {
  lat: number;
  lng: number;
}

const CIDADES: Record<string, LatLng> = {
  "são paulo": { lat: -23.5614, lng: -46.6558 },
  "sao paulo": { lat: -23.5614, lng: -46.6558 },
  "manaus": { lat: -3.1019, lng: -60.025 },
  "vitória": { lat: -20.3155, lng: -40.3128 },
  "vitoria": { lat: -20.3155, lng: -40.3128 },
  "catanduva": { lat: -21.1378, lng: -48.9728 },
  "araraquara": { lat: -21.7945, lng: -48.1758 },
  "são josé do rio preto": { lat: -20.8113, lng: -49.3758 },
  "sao jose do rio preto": { lat: -20.8113, lng: -49.3758 },
  "ribeirão preto": { lat: -21.1775, lng: -47.8103 },
  "ribeirao preto": { lat: -21.1775, lng: -47.8103 },
};

const FALLBACK: LatLng = { lat: -15.7801, lng: -47.9292 }; // Brasília — centro geográfico de referência

function normalize(city: string): string {
  return city.trim().toLowerCase();
}

export function hashSeed(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

export function coordsForCity(city?: string | null): LatLng {
  if (!city) return FALLBACK;
  return CIDADES[normalize(city)] ?? FALLBACK;
}
