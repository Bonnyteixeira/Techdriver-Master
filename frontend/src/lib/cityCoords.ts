// Tabela de coordenadas aproximadas das cidades onde a rede TechDriver opera.
// Não existe GPS em tempo real de motoristas/passageiros no backend ainda
// (o único dado geográfico real disponível são origem/destino das corridas) —
// por isso, posições de motoristas e passageiros na Central Operacional Live
// são simuladas: ancoradas no centro da cidade cadastrada + um deslocamento
// determinístico (mesmo id → sempre a mesma posição, sem "teleporte" a cada
// atualização).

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

/** Posição estável derivada de um id + cidade, com pequena oscilação lenta (aparência de "ao vivo" sem teleporte). */
export function simulatedPosition(id: string, city?: string | null, now = Date.now()): LatLng {
  const base = coordsForCity(city);
  const seed = hashSeed(id);
  const spread = 0.03; // ~3km de raio ao redor do centro da cidade
  const jitterLat = ((seed % 200) / 200 - 0.5) * spread;
  const jitterLng = (((seed * 7) % 200) / 200 - 0.5) * spread;

  // oscilação suave (período ~2min) para simular leve movimento contínuo, sem alterar a posição-base
  const phase = (seed % 1000) / 1000 * Math.PI * 2;
  const t = (now / 60000) * (Math.PI / 60) + phase;
  const driftLat = Math.sin(t) * 0.0015;
  const driftLng = Math.cos(t * 0.8) * 0.0015;

  return { lat: base.lat + jitterLat + driftLat, lng: base.lng + jitterLng + driftLng };
}
