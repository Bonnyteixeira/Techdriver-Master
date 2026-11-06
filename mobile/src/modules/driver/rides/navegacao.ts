// F5-08 — navegação do motorista. Antes o "Navegar" levava sempre ao
// embarque, mesmo com o passageiro a bordo; agora leva ao alvo da fase
// (embarque → próxima parada pendente → destino), o mesmo do ETA do servidor.
// A rota real (polyline do ETA) é desenhada no mapa. Lógica pura (jest-expo).

export type AppNavegacao = 'google' | 'waze' | 'apple';

interface Ponto { lat: number; lng: number }

interface RideNav {
  status: string;
  origemEndereco: string;
  origemLat: number | null;
  origemLng: number | null;
  destinoEndereco: string;
  destinoLat: number | null;
  destinoLng: number | null;
  paradas: { endereco: string; lat: number | null; lng: number | null; concluidaAt: string | null }[];
}

export interface AlvoNavegacao { rotulo: string; endereco: string; ponto: Ponto | null }

const pt = (lat: unknown, lng: unknown): Ponto | null =>
  lat != null && lng != null && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) ? { lat: Number(lat), lng: Number(lng) } : null;

export function alvoNavegacao(ride: RideNav): AlvoNavegacao {
  if (ride.status === 'EM_ANDAMENTO') {
    const i = ride.paradas.findIndex((p) => !p.concluidaAt);
    if (i !== -1) {
      const p = ride.paradas[i];
      return { rotulo: `Parada ${i + 1}`, endereco: p.endereco, ponto: pt(p.lat, p.lng) };
    }
    return { rotulo: 'Destino', endereco: ride.destinoEndereco, ponto: pt(ride.destinoLat, ride.destinoLng) };
  }
  return { rotulo: 'Embarque', endereco: ride.origemEndereco, ponto: pt(ride.origemLat, ride.origemLng) };
}

export function urlNavegacao(alvo: AlvoNavegacao, app: AppNavegacao): string {
  const q = encodeURIComponent(alvo.endereco);
  const p = alvo.ponto;
  switch (app) {
    case 'google':
      return p ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`
        : `https://www.google.com/maps/search/?api=1&query=${q}`;
    case 'waze':
      return p ? `https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes` : `https://waze.com/ul?q=${q}&navigate=yes`;
    default:
      return p ? `http://maps.apple.com/?daddr=${p.lat},${p.lng}&dirflg=d` : `http://maps.apple.com/?daddr=${q}`;
  }
}

// Polyline codificada do Google (algoritmo público) → pontos do mapa.
export function decodificarPolyline(codificada: string | null | undefined): { latitude: number; longitude: number }[] {
  if (!codificada) return [];
  const pontos: { latitude: number; longitude: number }[] = [];
  let i = 0; let lat = 0; let lng = 0;
  const proximo = () => {
    let resultado = 0; let shift = 0; let b: number;
    do {
      b = codificada.charCodeAt(i++) - 63;
      resultado |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20); // fim da string: NaN encerra o laço
    return resultado & 1 ? ~(resultado >> 1) : resultado >> 1;
  };
  while (i < codificada.length) {
    lat += proximo();
    lng += proximo();
    pontos.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
  }
  return pontos;
}
