import { Test, TestingModule } from '@nestjs/testing';
import { WeatherService } from './weather.service';
import { SettingsService } from '../settings/settings.service';
import { CitiesService } from '../cities/cities.service';
import { MapsService } from '../tracking/maps.service';

describe('WeatherService', () => {
  let service: WeatherService;
  let settingsService: { findAll: jest.Mock };
  let citiesService: { findOne: jest.Mock };
  let mapsService: { geocode: jest.Mock };
  const originalFetch = global.fetch;

  beforeEach(async () => {
    settingsService = { findAll: jest.fn().mockResolvedValue({ WEATHER_API_KEY: 'key-123' }) };
    citiesService = { findOne: jest.fn().mockResolvedValue({ id: 'city-1', name: 'São Paulo', state: 'SP' }) };
    mapsService = { geocode: jest.fn().mockResolvedValue({ lat: -23.55, lng: -46.63, formattedAddress: 'São Paulo, SP' }) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WeatherService,
        { provide: SettingsService, useValue: settingsService },
        { provide: CitiesService, useValue: citiesService },
        { provide: MapsService, useValue: mapsService },
      ],
    }).compile();

    service = module.get<WeatherService>(WeatherService);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('retorna null quando WEATHER_API_KEY não está configurada (nunca dado fake)', async () => {
    settingsService.findAll.mockResolvedValue({});
    const result = await service.getForCity('city-1');
    expect(result).toBeNull();
    expect(mapsService.geocode).not.toHaveBeenCalled();
  });

  it('geocodifica a cidade e normaliza a resposta da OpenWeatherMap', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        main: { temp: 27.4, humidity: 60 },
        weather: [{ main: 'Clear', description: 'céu limpo', icon: '01d' }],
        wind: { speed: 3 },
      }),
    }) as any;

    const result = await service.getForCity('city-1');
    expect(mapsService.geocode).toHaveBeenCalledWith('São Paulo, SP, Brasil');
    expect(result).toMatchObject({ temperaturaC: 27, condicao: 'Clear', umidade: 60 });
  });

  it('usa cache dentro do TTL — não chama fetch/geocode de novo pra mesma cidade', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ main: { temp: 20, humidity: 50 }, weather: [{ main: 'Clouds', description: 'nublado', icon: '02d' }] }),
    }) as any;

    await service.getForCity('city-1');
    await service.getForCity('city-1');
    expect(mapsService.geocode).toHaveBeenCalledTimes(1);
    expect((global.fetch as jest.Mock)).toHaveBeenCalledTimes(1);
  });

  it('retorna null quando a cidade não é encontrada', async () => {
    citiesService.findOne.mockResolvedValue(null);
    const result = await service.getForCity('inexistente');
    expect(result).toBeNull();
  });
});
