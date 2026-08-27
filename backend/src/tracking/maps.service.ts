import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SettingsService } from '../settings/settings.service';

export interface RouteResult {
  distanceKm: number;
  durationMinutes: number;
  polyline?: string;
  // Só preenchido quando getRoute() é chamado com { withTraffic: true } e a
  // Directions API retorna duration_in_traffic (aba Mobilidade e Trânsito da
  // Central de Inteligência Urbana). undefined nos demais chamadores, que não
  // pagam o custo/latência extra do parâmetro de trânsito.
  durationInTrafficMinutes?: number;
}

export interface GetRouteOptions {
  withTraffic?: boolean;
}

export interface GeocodeResult {
  lat: number;
  lng: number;
  formattedAddress: string;
}

export interface GasStation {
  id: string;
  name: string;
  lat: number;
  lng: number;
  address: string | null;
  openNow: boolean | null;
}

export interface PlaceSuggestion {
  placeId: string;
  mainText: string;
  secondaryText: string | null;
}

export interface PlaceDetails {
  placeId: string;
  formattedAddress: string;
  lat: number;
  lng: number;
}

@Injectable()
export class MapsService {
  private readonly logger = new Logger(MapsService.name);
  private readonly envApiKey: string;

  constructor(
    private readonly config: ConfigService,
    private readonly settingsService: SettingsService,
  ) {
    this.envApiKey = this.config.get<string>('GOOGLE_MAPS_API_KEY', '');
  }

  // A chave configurada em Plataforma & Integrações → Google Maps (tabela `settings`,
  // escopo global) tem prioridade sobre a variável de ambiente — é o que o MASTER_ADMIN
  // efetivamente edita em runtime, sem precisar reiniciar o backend. GOOGLE_MAPS_API_KEY
  // no .env continua funcionando como fallback para quem prefere configurar só por env.
  private async resolveApiKey(): Promise<string> {
    const settings = await this.settingsService.findAll(null).catch(() => ({}) as Record<string, string>);
    return settings.GOOGLE_MAPS_API_KEY || this.envApiKey;
  }

  async getRoute(
    originLat: number, originLng: number,
    destLat: number, destLng: number,
    options?: GetRouteOptions,
  ): Promise<RouteResult> {
    const apiKey = await this.resolveApiKey();
    if (!apiKey) {
      this.logger.warn('GOOGLE_MAPS_API_KEY não configurado (nem em Plataforma & Integrações, nem no .env) — usando cálculo Haversine como fallback');
      return this.haversineRoute(originLat, originLng, destLat, destLng);
    }
    try {
      let url = `https://maps.googleapis.com/maps/api/directions/json?origin=${originLat},${originLng}&destination=${destLat},${destLng}&key=${apiKey}&language=pt-BR`;
      if (options?.withTraffic) url += `&departure_time=now&traffic_model=best_guess`;
      const res = await fetch(url);
      const data = await res.json() as any;
      if (data.status !== 'OK' || !data.routes?.length) {
        this.logger.warn(`Google Directions falhou (${data.status}), usando Haversine`);
        return this.haversineRoute(originLat, originLng, destLat, destLng);
      }
      const leg = data.routes[0].legs[0];
      return {
        distanceKm: leg.distance.value / 1000,
        durationMinutes: Math.ceil(leg.duration.value / 60),
        polyline: data.routes[0].overview_polyline?.points,
        durationInTrafficMinutes: leg.duration_in_traffic ? Math.ceil(leg.duration_in_traffic.value / 60) : undefined,
      };
    } catch (err) {
      this.logger.error('Google Directions error:', err.message);
      return this.haversineRoute(originLat, originLng, destLat, destLng);
    }
  }

  async geocode(address: string): Promise<GeocodeResult | null> {
    const apiKey = await this.resolveApiKey();
    if (!apiKey) {
      this.logger.warn('Geocoding indisponível — configure a chave em Plataforma & Integrações → Google Maps ou em GOOGLE_MAPS_API_KEY');
      return null;
    }
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${apiKey}&language=pt-BR`;
      const res = await fetch(url);
      const data = await res.json() as any;
      if (data.status !== 'OK' || !data.results?.length) return null;
      const { lat, lng } = data.results[0].geometry.location;
      return { lat, lng, formattedAddress: data.results[0].formatted_address };
    } catch (err) {
      this.logger.error('Geocode error:', err.message);
      return null;
    }
  }

  // Geocoding reverso (lat/lng → endereço) — "Saindo de" na tela de
  // Solicitar Corrida (app passageiro), preenchido automaticamente a partir
  // do GPS real, nunca um texto genérico tipo "Sua localização atual".
  async reverseGeocode(lat: number, lng: number): Promise<GeocodeResult | null> {
    const apiKey = await this.resolveApiKey();
    if (!apiKey) return null;
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${apiKey}&language=pt-BR`;
      const res = await fetch(url);
      const data = await res.json() as any;
      if (data.status !== 'OK' || !data.results?.length) return null;
      return { lat, lng, formattedAddress: data.results[0].formatted_address };
    } catch (err) {
      this.logger.error('Reverse geocode error:', err.message);
      return null;
    }
  }

  // Roads API (Speed Limits) — cobertura de dados é histórica/restrita a poucos
  // países (majoritariamente EUA); fora dessa cobertura a API responde vazio,
  // não erro — aqui isso vira null e o app simplesmente não mostra limite,
  // nunca quebra o velocímetro.
  async getSpeedLimitKmh(lat: number, lng: number): Promise<number | null> {
    const apiKey = await this.resolveApiKey();
    if (!apiKey) return null;
    try {
      const url = `https://roads.googleapis.com/v1/speedLimits?path=${lat},${lng}&units=KPH&key=${apiKey}`;
      const res = await fetch(url);
      const data = await res.json() as any;
      const limit = data?.speedLimits?.[0]?.speedLimit;
      return typeof limit === 'number' ? Math.round(limit) : null;
    } catch (err) {
      this.logger.error('Roads API speedLimits error:', err.message);
      return null;
    }
  }

  // Places API (Nearby Search) — postos de combustível próximos, pro ícone
  // "Posto de Combustível" da Home do motorista. Sem fallback (diferente de
  // getRoute/geocode): se a Places API não estiver habilitada/sem cota, volta
  // lista vazia — o FAB some sem markers em vez de quebrar o mapa.
  async getNearbyGasStations(lat: number, lng: number, radiusMeters = 5000): Promise<GasStation[]> {
    const apiKey = await this.resolveApiKey();
    if (!apiKey) return [];
    try {
      const url = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${lat},${lng}&radius=${radiusMeters}&type=gas_station&key=${apiKey}&language=pt-BR`;
      const res = await fetch(url);
      const data = await res.json() as any;
      if (data.status !== 'OK') {
        this.logger.warn(`Places API nearbysearch status=${data.status} ${data.error_message ?? ''}`.trim());
        return [];
      }
      if (!data.results?.length) return [];
      return data.results.slice(0, 20).map((r: any) => ({
        id: r.place_id,
        name: r.name,
        lat: r.geometry?.location?.lat,
        lng: r.geometry?.location?.lng,
        address: r.vicinity ?? null,
        openNow: r.opening_hours?.open_now ?? null,
      })).filter((g: GasStation) => typeof g.lat === 'number' && typeof g.lng === 'number');
    } catch (err) {
      this.logger.error('Places API nearbysearch error:', err.message);
      return [];
    }
  }

  // Places Autocomplete — tela de Solicitar Corrida (busca de destino).
  // Usa a Places API "clássica" (place/autocomplete/json) de propósito, não
  // a "Places API (New)" — a New é um produto separado na Google Cloud
  // (precisa ser habilitado à parte, mesmo com a clássica já ativa; achado
  // real ao testar em produção). `sessiontoken` agrupa autocomplete+details
  // numa única sessão faturável (recomendação do Google); `lat/lng` viram
  // location+radius (prioriza resultados perto do passageiro, sem
  // restringir a busca só a essa área). Sem fallback — sem chave/sem cota,
  // volta lista vazia (mesmo espírito de getNearbyGasStations acima).
  async placesAutocomplete(input: string, sessionToken: string, lat?: number, lng?: number): Promise<PlaceSuggestion[]> {
    const apiKey = await this.resolveApiKey();
    if (!apiKey || !input.trim()) return [];
    try {
      const params = new URLSearchParams({
        input, key: apiKey, language: 'pt-BR', components: 'country:br', sessiontoken: sessionToken,
      });
      if (lat != null && lng != null) {
        params.set('location', `${lat},${lng}`);
        params.set('radius', '30000');
      }
      const res = await fetch(`https://maps.googleapis.com/maps/api/place/autocomplete/json?${params}`);
      const data = await res.json() as any;
      if (data.status !== 'OK') {
        if (data.status !== 'ZERO_RESULTS') this.logger.warn(`Places Autocomplete falhou (${data.status}) ${data.error_message ?? ''}`.trim());
        return [];
      }
      return (data.predictions ?? []).map((p: any) => ({
        placeId: p.place_id,
        mainText: p.structured_formatting?.main_text ?? p.description ?? '',
        secondaryText: p.structured_formatting?.secondary_text ?? null,
      }));
    } catch (err) {
      this.logger.error('Places Autocomplete error:', err.message);
      return [];
    }
  }

  // Resolve um placeId escolhido nas sugestões pra lat/lng+endereço formatado
  // — chamado só quando o passageiro TOCA numa sugestão (não a cada tecla),
  // fecha a mesma sessão faturável do autocomplete acima. Mesma Places API
  // clássica (place/details/json) do método acima.
  async placeDetails(placeId: string, sessionToken: string): Promise<PlaceDetails | null> {
    const apiKey = await this.resolveApiKey();
    if (!apiKey) return null;
    try {
      const params = new URLSearchParams({
        place_id: placeId, key: apiKey, language: 'pt-BR', sessiontoken: sessionToken,
        fields: 'formatted_address,geometry',
      });
      const res = await fetch(`https://maps.googleapis.com/maps/api/place/details/json?${params}`);
      const data = await res.json() as any;
      if (data.status !== 'OK' || !data.result?.geometry?.location) {
        if (data.status !== 'OK') this.logger.warn(`Places Details falhou (${data.status}) ${data.error_message ?? ''}`.trim());
        return null;
      }
      return {
        placeId,
        formattedAddress: data.result.formatted_address ?? '',
        lat: data.result.geometry.location.lat,
        lng: data.result.geometry.location.lng,
      };
    } catch (err) {
      this.logger.error('Places Details error:', err.message);
      return null;
    }
  }

  private haversineRoute(lat1: number, lng1: number, lat2: number, lng2: number): RouteResult {
    const R = 6371;
    const dLat = this.toRad(lat2 - lat1);
    const dLng = this.toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(this.toRad(lat1)) * Math.cos(this.toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    const distanceKm = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    // Estimate: ~30 km/h average urban speed
    const durationMinutes = Math.ceil((distanceKm / 30) * 60);
    return { distanceKm: Math.round(distanceKm * 100) / 100, durationMinutes };
  }

  private toRad(deg: number): number {
    return (deg * Math.PI) / 180;
  }
}
