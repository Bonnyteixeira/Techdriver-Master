import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { UrbanIntelligenceService } from './urban-intelligence.service';
import { StrategicPoint } from './entities/strategic-point.entity';
import { UrbanEvent } from './entities/urban-event.entity';
import { CriticalRoute } from './entities/critical-route.entity';
import { CitiesService } from '../cities/cities.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { EventsGateway } from '../events/events.gateway';
import { GeofencesService } from '../geofences/geofences.service';
import { HeatmapService } from '../heatmap/heatmap.service';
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
  take: jest.fn().mockReturnThis(),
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
  let eventsRepo: ReturnType<typeof makeRepo>;
  let routesRepo: ReturnType<typeof makeRepo>;
  let eventsGateway: { broadcastToTenant: jest.Mock; broadcastGlobal: jest.Mock };
  let mapsService: { getRoute: jest.Mock };
  let citiesService: { findByIds: jest.Mock; findOne: jest.Mock };
  let heatmapService: { getHeatmap: jest.Mock };
  let aiService: { getInsights: jest.Mock };
  let geofencesService: { list: jest.Mock };
  let weatherService: { getForCity: jest.Mock };

  beforeEach(async () => {
    pointsRepo = makeRepo();
    eventsRepo = makeRepo();
    routesRepo = makeRepo();
    eventsGateway = { broadcastToTenant: jest.fn(), broadcastGlobal: jest.fn() };
    mapsService = { getRoute: jest.fn() };
    citiesService = { findByIds: jest.fn().mockResolvedValue([]), findOne: jest.fn().mockResolvedValue({ id: 'city-1', name: 'Cidade Teste', state: 'SP' }) };
    heatmapService = { getHeatmap: jest.fn().mockResolvedValue({ points: [], franquias: [], diaMaisMovimentado: null }) };
    aiService = { getInsights: jest.fn().mockResolvedValue({ corridas: { total: 0, taxaCancelamento: 0 }, insights: [] }) };
    geofencesService = { list: jest.fn().mockResolvedValue([]) };
    weatherService = { getForCity: jest.fn().mockResolvedValue(null) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UrbanIntelligenceService,
        { provide: getRepositoryToken(StrategicPoint), useValue: pointsRepo },
        { provide: getRepositoryToken(UrbanEvent), useValue: eventsRepo },
        { provide: getRepositoryToken(CriticalRoute), useValue: routesRepo },
        { provide: CitiesService, useValue: citiesService },
        { provide: AuditLogsService, useValue: { log: jest.fn() } },
        { provide: EventsGateway, useValue: eventsGateway },
        { provide: GeofencesService, useValue: geofencesService },
        { provide: HeatmapService, useValue: heatmapService },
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
    mockQB.take.mockReturnThis();
    mockQB.getMany.mockResolvedValue([]);
    citiesService.findByIds.mockResolvedValue([]);
    citiesService.findOne.mockResolvedValue({ id: 'city-1', name: 'Cidade Teste', state: 'SP' });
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

    it('lança ForbiddenException ao LER ponto de outro tenant (IDOR)', async () => {
      pointsRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A', cidadeId: 'city-1' });
      await expect(service.getStrategicPoint('p1', franquiaB)).rejects.toThrow(ForbiddenException);
    });

    it('permite LER ponto de rede (tenantId null) de qualquer franquia', async () => {
      pointsRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: null, cidadeId: 'city-1' });
      await expect(service.getStrategicPoint('p1', franquiaB)).resolves.toBeDefined();
    });

    it('lança ForbiddenException ao EXCLUIR ponto de outro tenant', async () => {
      pointsRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
      await expect(service.removeStrategicPoint('p1', franquiaB)).rejects.toThrow(ForbiddenException);
      expect(pointsRepo.delete).not.toHaveBeenCalled();
    });

    it('franquia NUNCA edita ponto de rede (tenantId null) — só a Matriz', async () => {
      pointsRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: null, cidadeId: 'city-1' });
      await expect(service.updateStrategicPoint('p1', { nome: 'X' }, franquiaA)).rejects.toThrow(ForbiddenException);
    });
  });

  // Certificação de produção — integridade referencial: cidadeId nunca era
  // verificado contra a tabela real de cidades (sem FK, sem checagem no
  // service). Um id forjado/errado criava registro órfão silenciosamente.
  describe('integridade referencial — cidadeId deve existir', () => {
    it('createStrategicPoint rejeita cidadeId inexistente', async () => {
      citiesService.findOne.mockRejectedValue(new NotFoundException('Cidade não encontrada'));
      await expect(
        service.createStrategicPoint({ nome: 'X', tipo: 'AEROPORTO', cidadeId: 'city-fantasma', lat: 1, lng: 1 } as any, franquiaA, 'u1'),
      ).rejects.toThrow(NotFoundException);
      expect(pointsRepo.save).not.toHaveBeenCalled();
    });

    it('createCriticalRoute rejeita cidadeId inexistente', async () => {
      citiesService.findOne.mockRejectedValue(new NotFoundException('Cidade não encontrada'));
      await expect(
        service.createCriticalRoute({ nome: 'X', cidadeId: 'city-fantasma', origemEndereco: 'A', origemLat: 1, origemLng: 1, destinoEndereco: 'B', destinoLat: 2, destinoLng: 2 } as any, franquiaA, 'u1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('createUrbanEvent rejeita cidadeId inexistente', async () => {
      citiesService.findOne.mockRejectedValue(new NotFoundException('Cidade não encontrada'));
      await expect(
        service.createUrbanEvent({ nome: 'X', tipo: 'SHOW', cidadeId: 'city-fantasma', dataInicio: '2026-01-01T10:00:00Z', dataFim: '2026-01-01T12:00:00Z' } as any, franquiaA, 'u1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('updateStrategicPoint rejeita novo cidadeId inexistente', async () => {
      pointsRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A', cidadeId: 'city-1' });
      citiesService.findOne.mockRejectedValue(new NotFoundException('Cidade não encontrada'));
      await expect(service.updateStrategicPoint('p1', { cidadeId: 'city-fantasma' }, franquiaA)).rejects.toThrow(NotFoundException);
    });
  });

  // Certificação de produção — regra de negócio ausente: nada impedia um
  // Evento Urbano "terminar antes de começar", corrompendo o filtro `ativo`.
  describe('regra de negócio — janela de datas do Evento Urbano', () => {
    it('createUrbanEvent rejeita dataFim anterior a dataInicio', async () => {
      await expect(
        service.createUrbanEvent({
          nome: 'Show', tipo: 'SHOW', cidadeId: 'city-1',
          dataInicio: '2026-06-10T20:00:00Z', dataFim: '2026-06-09T20:00:00Z',
        } as any, franquiaA, 'u1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('createUrbanEvent aceita dataFim igual a dataInicio (evento instantâneo)', async () => {
      eventsRepo.save.mockResolvedValue({ id: 'e1', tenantId: 'tenant-A', cidadeId: 'city-1' });
      await expect(
        service.createUrbanEvent({
          nome: 'Lançamento', tipo: 'SHOW', cidadeId: 'city-1',
          dataInicio: '2026-06-10T20:00:00Z', dataFim: '2026-06-10T20:00:00Z',
        } as any, franquiaA, 'u1'),
      ).resolves.toBeDefined();
    });

    it('updateUrbanEvent rejeita quando a nova dataInicio ultrapassa a dataFim já cadastrada', async () => {
      eventsRepo.findOne.mockResolvedValue({
        id: 'e1', tenantId: 'tenant-A', cidadeId: 'city-1',
        dataInicio: new Date('2026-06-10T10:00:00Z'), dataFim: new Date('2026-06-10T12:00:00Z'),
      });
      await expect(
        service.updateUrbanEvent('e1', { dataInicio: '2026-06-10T13:00:00Z' } as any, franquiaA),
      ).rejects.toThrow(BadRequestException);
    });

    it('updateUrbanEvent permite editar outros campos sem tocar nas datas', async () => {
      eventsRepo.findOne
        .mockResolvedValueOnce({
          id: 'e1', tenantId: 'tenant-A', cidadeId: 'city-1',
          dataInicio: new Date('2026-06-10T10:00:00Z'), dataFim: new Date('2026-06-10T12:00:00Z'),
        })
        .mockResolvedValueOnce({
          id: 'e1', tenantId: 'tenant-A', cidadeId: 'city-1', nome: 'Novo nome',
          dataInicio: new Date('2026-06-10T10:00:00Z'), dataFim: new Date('2026-06-10T12:00:00Z'),
        });
      await expect(service.updateUrbanEvent('e1', { nome: 'Novo nome' }, franquiaA)).resolves.toBeDefined();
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

    // Certificação de produção — achado real: cada chamada custava 1 requisição
    // paga à Directions API POR rota crítica, sem cache nenhum (custo/latência
    // multiplicados por polling do dashboard). Cache curto por (cidade,tenant).
    it('cacheia o resultado — segunda chamada dentro do TTL não repete a chamada à Directions API', async () => {
      mockQB.getMany.mockResolvedValue([{ id: 'r1', nome: 'Rota 1', origemLat: -23.5, origemLng: -46.6, destinoLat: -23.6, destinoLng: -46.7 }]);
      mapsService.getRoute.mockResolvedValue({ distanceKm: 10, durationMinutes: 20, durationInTrafficMinutes: 21 });

      await service.getMobilidade('city-1', franquiaA);
      await service.getMobilidade('city-1', franquiaA);

      expect(mapsService.getRoute).toHaveBeenCalledTimes(1);
    });

    it('o cache NUNCA vaza entre tenants diferentes (mesma cidade)', async () => {
      mockQB.getMany.mockResolvedValue([{ id: 'r1', nome: 'Rota A', origemLat: -23.5, origemLng: -46.6, destinoLat: -23.6, destinoLng: -46.7 }]);
      mapsService.getRoute.mockResolvedValue({ distanceKm: 10, durationMinutes: 20, durationInTrafficMinutes: 21 });

      await service.getMobilidade('city-1', franquiaA);
      await service.getMobilidade('city-1', franquiaB);

      expect(mapsService.getRoute).toHaveBeenCalledTimes(2);
    });
  });

  describe('isolamento multi-tenant — Rotas Críticas', () => {
    it('lança ForbiddenException ao editar rota crítica de outro tenant', async () => {
      routesRepo.findOne.mockResolvedValue({ id: 'r1', tenantId: 'tenant-A' });
      await expect(service.updateCriticalRoute('r1', { nome: 'X' }, franquiaB)).rejects.toThrow(ForbiddenException);
    });

    it('lança ForbiddenException ao EXCLUIR rota crítica de outro tenant', async () => {
      routesRepo.findOne.mockResolvedValue({ id: 'r1', tenantId: 'tenant-A' });
      await expect(service.removeCriticalRoute('r1', franquiaB)).rejects.toThrow(ForbiddenException);
      expect(routesRepo.delete).not.toHaveBeenCalled();
    });
  });

  describe('isolamento multi-tenant — Eventos Urbanos', () => {
    it('lança ForbiddenException ao LER evento urbano de outro tenant', async () => {
      eventsRepo.findOne.mockResolvedValue({ id: 'e1', tenantId: 'tenant-A', cidadeId: 'city-1' });
      await expect(service.getUrbanEvent('e1', franquiaB)).rejects.toThrow(ForbiddenException);
    });

    it('lança ForbiddenException ao EXCLUIR evento urbano de outro tenant', async () => {
      eventsRepo.findOne.mockResolvedValue({ id: 'e1', tenantId: 'tenant-A' });
      await expect(service.removeUrbanEvent('e1', franquiaB)).rejects.toThrow(ForbiddenException);
      expect(eventsRepo.delete).not.toHaveBeenCalled();
    });
  });

  // Certificação de produção — nenhuma listagem devolve a tabela inteira
  // sem teto (mesmo padrão já usado em Corridas/Motoristas/Veículos).
  describe('teto de listagem (sem paginação sem fim)', () => {
    it('listStrategicPoints aplica take() na query', async () => {
      await service.listStrategicPoints(franquiaA);
      expect(mockQB.take).toHaveBeenCalledWith(500);
    });

    it('listUrbanEvents aplica take() na query', async () => {
      await service.listUrbanEvents(franquiaA);
      expect(mockQB.take).toHaveBeenCalledWith(500);
    });

    it('listCriticalRoutes aplica take() na query', async () => {
      await service.listCriticalRoutes(franquiaA);
      expect(mockQB.take).toHaveBeenCalledWith(500);
    });
  });

  describe('getZonasComMovimento — agregação geométrica real (sem número fabricado)', () => {
    it('conta pontos do heatmap dentro do círculo/polígono de cada zona', async () => {
      geofencesService.list.mockResolvedValue([
        { id: 'z1', nome: 'Zona Círculo', cidadeNome: 'SP/SP', cor: '#fff', status: 'Ativa', tipoDesenho: 'CIRCULO', circuloCentro: { lat: -23.55, lng: -46.63 }, circuloRaioMetros: 1000 },
        { id: 'z2', nome: 'Zona Polígono', cidadeNome: 'SP/SP', cor: '#000', status: 'Ativa', tipoDesenho: 'POLIGONO', poligono: [
          { lat: -23.0, lng: -46.0 }, { lat: -23.0, lng: -45.9 }, { lat: -22.9, lng: -45.9 }, { lat: -22.9, lng: -46.0 },
        ] },
      ]);
      heatmapService.getHeatmap.mockResolvedValue({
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
        { id: 'z1', nome: 'Zona Vazia', cidadeNome: 'SP/SP', cor: '#fff', status: 'Ativa', tipoDesenho: 'CIRCULO', circuloCentro: { lat: 0, lng: 0 }, circuloRaioMetros: 100 },
      ]);
      heatmapService.getHeatmap.mockResolvedValue({ points: [] });

      const result = await service.getZonasComMovimento(franquiaA);
      expect(result[0].corridasRecentes).toBe(0);
      expect(result[0].nivelDemanda).toBe('baixa');
    });

    // CU-07 — dependência cruzada com risco identificado: GeofencesService.list()
    // devolve zonas em QUALQUER status (é o certo pra tela de gestão, que
    // precisa reativar uma cerca desativada) — o CONSUMIDOR (aqui) precisa
    // filtrar Ativa, senão uma zona desativada aparece com demanda no app.
    it('exclui zonas com status Inativa (não aparecem em "Regiões da Cidade")', async () => {
      geofencesService.list.mockResolvedValue([
        { id: 'z1', nome: 'Zona Ativa', cidadeNome: 'SP/SP', cor: '#fff', status: 'Ativa', tipoDesenho: 'CIRCULO', circuloCentro: { lat: 0, lng: 0 }, circuloRaioMetros: 100 },
        { id: 'z2', nome: 'Zona Desativada', cidadeNome: 'SP/SP', cor: '#000', status: 'Inativa', tipoDesenho: 'CIRCULO', circuloCentro: { lat: 1, lng: 1 }, circuloRaioMetros: 100 },
      ]);
      heatmapService.getHeatmap.mockResolvedValue({ points: [] });

      const result = await service.getZonasComMovimento(franquiaA);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('z1');
    });
  });

  describe('getDashboard', () => {
    it('compõe heatmap + eventos + clima sem quebrar quando não há cidade de referência', async () => {
      const data = await service.getDashboard(franquiaA);
      // Gate Final — delega ao HeatmapService Enterprise; o escopo de tenant é
      // resolvido server-side (passa o `user` do JWT + tenantIdParam), não um
      // tenantId pré-mastigado.
      expect(heatmapService.getHeatmap).toHaveBeenCalledWith(expect.objectContaining({ user: franquiaA }));
      expect(weatherService.getForCity).not.toHaveBeenCalled();
      expect(data.climaOperacional).toBeNull();
    });

    // Certificação de produção — achado real: um Promise.all único derrubava o
    // dashboard INTEIRO se qualquer uma das 6 fontes falhasse, mesmo widgets
    // sem nenhuma relação com a fonte que caiu (ex.: AiService fora do ar
    // também tirava o heatmap de corridas, que não depende de IA nenhuma).
    it('degrada com segurança quando AiService está fora do ar — dashboard continua respondendo', async () => {
      aiService.getInsights.mockRejectedValue(new Error('AI service indisponível'));
      const data = await service.getDashboard(franquiaA);
      expect(data.demanda).toEqual({ totalCorridas: 0, taxaCancelamento: 0 });
      expect(data).toHaveProperty('areasMovimentadas'); // resto do dashboard segue montado
    });

    it('degrada com segurança quando o heatmap de corridas falha', async () => {
      heatmapService.getHeatmap.mockRejectedValue(new Error('timeout no banco'));
      const data = await service.getDashboard(franquiaA);
      expect(data.areasMovimentadas).toEqual([]);
      expect(data.corridasAmostraHeatmap).toBe(0);
    });

    it('degrada com segurança quando o clima falha (não derruba o resto do dashboard)', async () => {
      geofencesService.list.mockResolvedValue([{ id: 'a1', cidadeId: 'city-1', status: 'Ativa' }]);
      weatherService.getForCity.mockRejectedValue(new Error('OpenWeatherMap timeout'));
      const data = await service.getDashboard(franquiaA);
      expect(data.climaOperacional).toBeNull();
    });
  });

  describe('getInsights — resiliência', () => {
    it('propaga erro quando a base de IA falha (sem insight nenhum sem ela)', async () => {
      aiService.getInsights.mockRejectedValue(new Error('AI service indisponível'));
      await expect(service.getInsights(franquiaA)).rejects.toThrow('AI service indisponível');
    });

    it('degrada a correlação urbana sem derrubar os insights de IA quando geofences falha', async () => {
      geofencesService.list.mockRejectedValue(new Error('timeout'));
      const data: any = await service.getInsights(franquiaA);
      expect(data.urbano.areasOperacionaisAtivas).toBe(0);
      expect(data.corridas).toBeDefined(); // base de IA preservada
    });
  });
});
