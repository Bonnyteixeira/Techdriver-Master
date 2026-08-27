import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { UrbanIntelligenceService } from './urban-intelligence.service';
import { StrategicPoint } from './entities/strategic-point.entity';
import { UrbanEvent } from './entities/urban-event.entity';
import { CriticalRoute } from './entities/critical-route.entity';
import { CitiesService } from '../cities/cities.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { EventsGateway } from '../events/events.gateway';
import { GeofencesService } from '../geofences/geofences.service';
import { CorridasService } from '../corridas/corridas.service';
import { MapsService } from '../tracking/maps.service';
import { AiService } from '../ai/ai.service';
import { WeatherService } from './weather.service';

const franquiaA = { role: 'TENANT_ADMIN', tenantId: 'tenant-A' };
const franquiaB = { role: 'TENANT_ADMIN', tenantId: 'tenant-B' };
const matriz = { role: 'MASTER_ADMIN', tenantId: null };

const mockQB: any = {
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  getMany: jest.fn().mockResolvedValue([]),
};

function makeRepo() {
  return {
    findOne: jest.fn(),
    save: jest.fn(),
    create: jest.fn((x: any) => x),
    update: jest.fn(),
    delete: jest.fn(),
    createQueryBuilder: jest.fn().mockReturnValue(mockQB),
  };
}

describe('UrbanIntelligenceService', () => {
  let service: UrbanIntelligenceService;
  let pointsRepo: ReturnType<typeof makeRepo>;
  let eventsGateway: { broadcastToTenant: jest.Mock; broadcastGlobal: jest.Mock };
  let mapsService: { getRoute: jest.Mock };
  let citiesService: { findByIds: jest.Mock; findOne: jest.Mock };
  let corridasService: { getHeatmapData: jest.Mock };
  let aiService: { getInsights: jest.Mock };
  let geofencesService: { list: jest.Mock };
  let weatherService: { getForCity: jest.Mock };

  beforeEach(async () => {
    pointsRepo = makeRepo();
    eventsGateway = { broadcastToTenant: jest.fn(), broadcastGlobal: jest.fn() };
    mapsService = { getRoute: jest.fn() };
    citiesService = { findByIds: jest.fn().mockResolvedValue([]), findOne: jest.fn() };
    corridasService = { getHeatmapData: jest.fn().mockResolvedValue({ points: [], franquias: [], diaMaisMovimentado: null }) };
    aiService = { getInsights: jest.fn().mockResolvedValue({ corridas: { total: 0, taxaCancelamento: 0 }, insights: [] }) };
    geofencesService = { list: jest.fn().mockResolvedValue([]) };
    weatherService = { getForCity: jest.fn().mockResolvedValue(null) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UrbanIntelligenceService,
        { provide: getRepositoryToken(StrategicPoint), useValue: pointsRepo },
        { provide: getRepositoryToken(UrbanEvent), useValue: makeRepo() },
        { provide: getRepositoryToken(CriticalRoute), useValue: makeRepo() },
        { provide: CitiesService, useValue: citiesService },
        { provide: AuditLogsService, useValue: { log: jest.fn() } },
        { provide: EventsGateway, useValue: eventsGateway },
        { provide: GeofencesService, useValue: geofencesService },
        { provide: CorridasService, useValue: corridasService },
        { provide: MapsService, useValue: mapsService },
        { provide: AiService, useValue: aiService },
        { provide: WeatherService, useValue: weatherService },
      ],
    }).compile();

    service = module.get<UrbanIntelligenceService>(UrbanIntelligenceService);
    jest.clearAllMocks();
    mockQB.where.mockReturnThis();
    mockQB.andWhere.mockReturnThis();
    mockQB.orderBy.mockReturnThis();
    mockQB.getMany.mockResolvedValue([]);
    citiesService.findByIds.mockResolvedValue([]);
  });

  describe('isolamento multi-tenant — Pontos Estratégicos', () => {
    it('lança ForbiddenException ao editar ponto de outro tenant', async () => {
      pointsRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
      await expect(service.updateStrategicPoint('p1', { nome: 'X' }, franquiaB)).rejects.toThrow(ForbiddenException);
    });

    it('permite editar ponto do próprio tenant', async () => {
      pointsRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A', cidadeId: 'city-1' });
      await expect(service.updateStrategicPoint('p1', { nome: 'X' }, franquiaA)).resolves.toBeDefined();
    });

    it('MASTER_ADMIN edita ponto de qualquer tenant', async () => {
      pointsRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A', cidadeId: 'city-1' });
      await expect(service.updateStrategicPoint('p1', { nome: 'X' }, matriz)).resolves.toBeDefined();
    });

    it('lança NotFoundException quando o ponto não existe', async () => {
      pointsRepo.findOne.mockResolvedValue(null);
      await expect(service.getStrategicPoint('inexistente', franquiaA)).rejects.toThrow(NotFoundException);
    });
  });

  describe('urban.updated — emissão em tempo real (BR-CIU-008)', () => {
    it('emite pra tenant ao criar ponto estratégico de uma franquia', async () => {
      pointsRepo.save.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A', cidadeId: 'city-1' });
      await service.createStrategicPoint({ nome: 'Aeroporto', tipo: 'AEROPORTO' } as any, franquiaA, 'u1');
      expect(eventsGateway.broadcastToTenant).toHaveBeenCalledWith('tenant-A', 'urban.updated', expect.objectContaining({ resource: 'strategic_point' }));
      expect(eventsGateway.broadcastGlobal).not.toHaveBeenCalled();
    });

    it('emite globalmente ao criar ponto de rede (Matriz, tenantId null)', async () => {
      pointsRepo.save.mockResolvedValue({ id: 'p1', tenantId: null, cidadeId: 'city-1' });
      await service.createStrategicPoint({ nome: 'Aeroporto', tipo: 'AEROPORTO' } as any, matriz, 'u1');
      expect(eventsGateway.broadcastGlobal).toHaveBeenCalledWith('urban.updated', expect.objectContaining({ resource: 'strategic_point' }));
      expect(eventsGateway.broadcastToTenant).not.toHaveBeenCalled();
    });
  });

  describe('getMobilidade — classificação de congestionamento', () => {
    it('classifica LEVE quando o trânsito não atrasa a rota', async () => {
      mockQB.getMany.mockResolvedValue([{ id: 'r1', nome: 'Rota 1', origemLat: -23.5, origemLng: -46.6, destinoLat: -23.6, destinoLng: -46.7 }]);
      mapsService.getRoute.mockResolvedValue({ distanceKm: 10, durationMinutes: 20, durationInTrafficMinutes: 21 });
      const result = await service.getMobilidade('city-1', franquiaA);
      expect(result[0].nivelCongestionamento).toBe('LEVE');
    });

    it('classifica INTENSO quando o trânsito mais que dobra a duração normal', async () => {
      mockQB.getMany.mockResolvedValue([{ id: 'r1', nome: 'Rota 1', origemLat: -23.5, origemLng: -46.6, destinoLat: -23.6, destinoLng: -46.7 }]);
      mapsService.getRoute.mockResolvedValue({ distanceKm: 10, durationMinutes: 20, durationInTrafficMinutes: 35 });
      const result = await service.getMobilidade('city-1', franquiaA);
      expect(result[0].nivelCongestionamento).toBe('INTENSO');
    });
  });

  describe('getZonasComMovimento — agregação geométrica real (sem número fabricado)', () => {
    it('conta pontos do heatmap dentro do círculo/polígono de cada zona', async () => {
      geofencesService.list.mockResolvedValue([
        { id: 'z1', nome: 'Zona Círculo', cidadeNome: 'SP/SP', cor: '#fff', tipoDesenho: 'CIRCULO', circuloCentro: { lat: -23.55, lng: -46.63 }, circuloRaioMetros: 1000 },
        { id: 'z2', nome: 'Zona Polígono', cidadeNome: 'SP/SP', cor: '#000', tipoDesenho: 'POLIGONO', poligono: [
          { lat: -23.0, lng: -46.0 }, { lat: -23.0, lng: -45.9 }, { lat: -22.9, lng: -45.9 }, { lat: -22.9, lng: -46.0 },
        ] },
      ]);
      corridasService.getHeatmapData.mockResolvedValue({
        points: [
          { lat: -23.55, lng: -46.63 }, // dentro do círculo (centro exato)
          { lat: -22.95, lng: -45.95 }, // dentro do polígono
          { lat: -22.95, lng: -45.95 },
          { lat: 10, lng: 10 }, // fora de tudo
        ],
      });

      const result = await service.getZonasComMovimento(franquiaA);
      const z1 = result.find((z) => z.id === 'z1')!;
      const z2 = result.find((z) => z.id === 'z2')!;
      expect(z1.corridasRecentes).toBe(1);
      expect(z2.corridasRecentes).toBe(2);
      expect(z2.nivelDemanda).toBe('alta');
      expect(z1.nivelDemanda).toBe('media');
    });

    it('nivelDemanda é "baixa" quando a zona não tem nenhum ponto', async () => {
      geofencesService.list.mockResolvedValue([
        { id: 'z1', nome: 'Zona Vazia', cidadeNome: 'SP/SP', cor: '#fff', tipoDesenho: 'CIRCULO', circuloCentro: { lat: 0, lng: 0 }, circuloRaioMetros: 100 },
      ]);
      corridasService.getHeatmapData.mockResolvedValue({ points: [] });

      const result = await service.getZonasComMovimento(franquiaA);
      expect(result[0].corridasRecentes).toBe(0);
      expect(result[0].nivelDemanda).toBe('baixa');
    });
  });

  describe('getDashboard', () => {
    it('compõe heatmap + eventos + clima sem quebrar quando não há cidade de referência', async () => {
      const data = await service.getDashboard(franquiaA);
      expect(corridasService.getHeatmapData).toHaveBeenCalledWith({ tenantId: 'tenant-A' });
      expect(weatherService.getForCity).not.toHaveBeenCalled();
      expect(data.climaOperacional).toBeNull();
    });
  });
});
