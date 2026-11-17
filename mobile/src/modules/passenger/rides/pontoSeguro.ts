// Achado no teste em aparelho (2026-11-17): escolher um FAVORITO como destino
// derrubava o app — `(origin.lat + destination.lat) / 2` com destination.lat
// vindo da API como TEXTO ("-21.1378000", decimal do Postgres) concatenava em
// vez de somar, virava NaN e o Google Maps nativo lançava
// "southern latitude exceeds northern latitude (NaN > NaN)" (crash fatal).
// O backend passou a devolver número; aqui, toda coordenada que entra na tela
// de solicitação vira número, e um ponto inválido é recusado — nunca chega ao mapa.

export interface PontoComEndereco { address: string; lat: number; lng: number }

export function pontoSeguro(p: { address?: string | null; lat: unknown; lng: unknown } | null | undefined): PontoComEndereco | null {
  if (!p) return null;
  // Number(null) === 0 e Number('') === 0: ausente/vazio nunca vira o ponto 0,0.
  const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
  const lat = num(p.lat);
  const lng = num(p.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { address: p.address ?? '', lat, lng };
}
