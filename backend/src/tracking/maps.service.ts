import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SettingsService } from '../settings/settings.service';

export interface RouteResult {
  distanceKm: number;
  durationMinutes: number;
  polyline?: string;
}

export interface GeocodeResult {
  lat: number;
  lng: number;
  formattedAddress: string;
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
  ): Promise<RouteResult> {
    const apiKey = await this.resolveApiKey();
    if (!apiKey) {
      this.logger.warn('GOOGLE_MAPS_API_KEY não configurado (nem em Plataforma & Integrações, nem no .env) — usando cálculo Haversine como fallback');
      return this.haversineRoute(originLat, originLng, destLat, destLng);
    }
    try {
      const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${originLat},${originLng}&destination=${destLat},${destLng}&key=${apiKey}&language=pt-BR`;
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
