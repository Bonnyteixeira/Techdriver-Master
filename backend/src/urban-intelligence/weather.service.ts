import { Injectable, Logger } from '@nestjs/common';
import { SettingsService } from '../settings/settings.service';
import { CitiesService } from '../cities/cities.service';
import { MapsService } from '../tracking/maps.service';

export interface WeatherData {
  temperaturaC: number;
  condicao: string;
  descricao: string;
  icone: string;
  ventoKmh: number;
  umidade: number;
  chuvaProvavel: boolean;
  atualizadoEm: string;
}

const CACHE_TTL_MS = 25 * 60 * 1000;

// Clima Operacional (Dashboard Urbano). Sem coluna de lat/lng em City — a
// cidade é geocodificada sob demanda via MapsService.geocode() (mesma API já
// usada em toda a plataforma) e o resultado fica em cache curto por cidade,
// só pra não geocodificar + chamar a OpenWeatherMap a cada carregamento do
// dashboard. Sem chave/erro = null, nunca dado inventado.
@Injectable()
export class WeatherService {
  private readonly logger = new Logger(WeatherService.name);
  private readonly cache = new Map<string, { data: WeatherData | null; expiresAt: number }>();

  constructor(
    private readonly settingsService: SettingsService,
    private readonly citiesService: CitiesService,
    private readonly mapsService: MapsService,
  ) {}

  private async resolveApiKey(): Promise<string> {
    const settings = await this.settingsService.findAll(null).catch(() => ({}) as Record<string, string>);
    return settings.WEATHER_API_KEY || '';
  }

  async getForCity(cidadeId: string): Promise<WeatherData | null> {
    const cached = this.cache.get(cidadeId);
    if (cached && cached.expiresAt > Date.now()) return cached.data;

    const data = await this.fetchForCity(cidadeId);
    this.cache.set(cidadeId, { data, expiresAt: Date.now() + CACHE_TTL_MS });
    return data;
  }

  private async fetchForCity(cidadeId: string): Promise<WeatherData | null> {
    const apiKey = await this.resolveApiKey();
    if (!apiKey) {
      this.logger.warn('WEATHER_API_KEY não configurado — configure em Plataforma & Integrações → Clima');
      return null;
    }
    const city = await this.citiesService.findOne(cidadeId).catch(() => null);
    if (!city) return null;

    const geocoded = await this.mapsService.geocode(`${city.name}, ${city.state}, Brasil`);
    if (!geocoded) return null;

    try {
      const url = `https://api.openweathermap.org/data/2.5/weather?lat=${geocoded.lat}&lon=${geocoded.lng}&appid=${apiKey}&units=metric&lang=pt_br`;
      const res = await fetch(url);
      const body: any = await res.json();
      if (!res.ok || typeof body.main?.temp !== 'number') return null;
      return {
        temperaturaC: Math.round(body.main.temp),
        condicao: body.weather?.[0]?.main ?? '—',
        descricao: body.weather?.[0]?.description ?? '—',
        icone: body.weather?.[0]?.icon ?? '',
        ventoKmh: Math.round((body.wind?.speed ?? 0) * 3.6),
        umidade: body.main?.humidity ?? 0,
        chuvaProvavel: !!body.rain || (body.weather?.[0]?.main ?? '').toLowerCase().includes('rain'),
        atualizadoEm: new Date().toISOString(),
      };
    } catch (err) {
      this.logger.error('OpenWeatherMap error:', (err as Error).message);
      return null;
    }
  }
}
