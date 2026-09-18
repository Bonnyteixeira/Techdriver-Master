import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException } from '@nestjs/common';
import { GeofenceRulesService } from './geofence-rules.service';
import { Geofence, GeofenceStatus } from './entities/geofence.entity';
import { MetricsService } from '../observability/metrics.service';

// Quadrado ~1km em torno da Sé (SP).
const POLI = [
  { lat: -23.556, lng: -46.64 }, { lat: -23.556, lng: -46.63 },
  { lat: -23.546, lng: -46.63 }, { lat: -23.546, lng: -46.64 },
];
const DENTRO = { lat: -23.551, lng: -46.635 };
const FORA = { lat: -23.70, lng: -46.70 };

const cerca = (over: Partial<Geofence> = {}): Geofence => ({
  id: 'g1', tenantId: 'A', nome: 'Zona', descricao: null, cidadeId: 'c1',
  status: GeofenceStatus.ATIVA, tipoCobertura: 'PERSONALIZADA' as any, tipoDesenho: 'POLIGONO' as any,
  poligono: POLI, circuloCentro: null, circuloRaioMetros: 0 as any, centro: DENTRO, areaKm2: 0 as any,
  categoriasTodas: true, categoriasIds: [],
  regras: { permitirEmbarque: true, permitirDesembarque: true, permitirInicioCorrida: true, permitirFinalizacaoCorrida: true },
  cor: '#000', transparencia: 35, categoriaUrbana: null, tipoAreaOperacional: null,
  multiplicadorTarifa: null, prioridadeDistribuicao: null, createdAt: new Date(), updatedAt: new Date(),
  ...over,
});

const qb: any = {
  select: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  getMany: jest.fn().mockResolvedValue([]),
};
const repo = { createQueryBuilder: jest.fn().mockReturnValue(qb) };
const metrics = {
  startGeofenceRuleEval: jest.fn().mockReturnValue(() => undefined),
  observeGeofenceRulesLoaded: jest.fn(),
  incGeofenceActionBlocked: jest.fn(),
  incGeofenceCacheOp: jest.fn(),
};

describe('GeofenceRulesService — Critério 6 (regras operacionais)', () => {
  let service: GeofenceRulesService;

  beforeEach(async () => {
    const mod: TestingModule = await Test.createTestingModule({
      providers: [
        GeofenceRulesService,
        { provide: getRepositoryToken(Geofence), useValue: repo },
        { provide: MetricsService, useValue: metrics },
      ],
    }).compile();
    service = mod.get(GeofenceRulesService);
    jest.clearAllMocks();
    qb.select.mockReturnThis(); qb.where.mockReturnThis(); qb.andWhere.mockReturnThis();
  });

  it('cerca com permitir* = true não bloqueia nada (retrocompatível)', async () => {
    qb.getMany.mockResolvedValue([cerca()]);
    await expect(service.assertPermitido('A', null, DENTRO, 'permitirEmbarque')).resolves.toBeUndefined();
  });

  it('bloqueia embarque quando o ponto está DENTRO de cerca com permitirEmbarque=false', async () => {
    qb.getMany.mockResolvedValue([cerca({ regras: { ...cerca().regras, permitirEmbarque: false } })]);
    await expect(service.assertPermitido('A', null, DENTRO, 'permitirEmbarque')).rejects.toThrow(ConflictException);
    expect(metrics.incGeofenceActionBlocked).toHaveBeenCalledWith('permitirEmbarque');
  });

  it('NÃO bloqueia quando o ponto está FORA da cerca restritiva', async () => {
    qb.getMany.mockResolvedValue([cerca({ regras: { ...cerca().regras, permitirEmbarque: false } })]);
    await expect(service.assertPermitido('A', null, FORA, 'permitirEmbarque')).resolves.toBeUndefined();
  });

  it('cerca ESPECÍFICA de outra categoria não bloqueia', async () => {
    qb.getMany.mockResolvedValue([cerca({
      categoriasTodas: false, categoriasIds: ['cat-X'],
      regras: { ...cerca().regras, permitirEmbarque: false },
    })]);
    await expect(service.assertPermitido('A', 'cat-Y', DENTRO, 'permitirEmbarque')).resolves.toBeUndefined();
  });

  it('cerca ESPECÍFICA da categoria alvo bloqueia', async () => {
    qb.getMany.mockResolvedValue([cerca({
      categoriasTodas: false, categoriasIds: ['cat-Y'],
      regras: { ...cerca().regras, permitirInicioCorrida: false },
    })]);
    await expect(service.assertPermitido('A', 'cat-Y', DENTRO, 'permitirInicioCorrida')).rejects.toThrow(ConflictException);
  });

  it('sem coordenada → não checa (não inventa bloqueio)', async () => {
    qb.getMany.mockResolvedValue([cerca({ regras: { ...cerca().regras, permitirEmbarque: false } })]);
    await expect(service.assertPermitido('A', null, null, 'permitirEmbarque')).resolves.toBeUndefined();
    await expect(service.assertPermitido('A', null, { lat: NaN, lng: 0 }, 'permitirEmbarque')).resolves.toBeUndefined();
  });

  it('círculo: ponto dentro do raio bloqueia', async () => {
    qb.getMany.mockResolvedValue([cerca({
      tipoDesenho: 'CIRCULO' as any, poligono: [], circuloCentro: DENTRO, circuloRaioMetros: 1000 as any,
      regras: { ...cerca().regras, permitirFinalizacaoCorrida: false },
    })]);
    await expect(service.assertPermitido('A', null, DENTRO, 'permitirFinalizacaoCorrida')).rejects.toThrow(ConflictException);
  });

  it('cache: 2ª chamada no mesmo tenant não refaz a query', async () => {
    qb.getMany.mockResolvedValue([cerca()]);
    await service.assertPermitido('A', null, DENTRO, 'permitirEmbarque');
    await service.assertPermitido('A', null, DENTRO, 'permitirDesembarque');
    // 1 carregamento = 2 queries (própria + rede); a 2ª chamada usa o cache.
    expect(repo.createQueryBuilder).toHaveBeenCalledTimes(2);
    expect(metrics.incGeofenceCacheOp).toHaveBeenCalledWith('hit');
  });

  it('invalidar(tenant) força novo carregamento', async () => {
    qb.getMany.mockResolvedValue([cerca()]);
    await service.assertPermitido('A', null, DENTRO, 'permitirEmbarque');
    service.invalidar('A');
    await service.assertPermitido('A', null, DENTRO, 'permitirEmbarque');
    expect(repo.createQueryBuilder).toHaveBeenCalledTimes(4); // 2 carregamentos × 2 queries
  });

  it('invalidar(null) limpa o cache de TODOS os tenants (cerca de rede)', async () => {
    qb.getMany.mockResolvedValue([cerca()]);
    await service.assertPermitido('A', null, DENTRO, 'permitirEmbarque');
    await service.assertPermitido('B', null, DENTRO, 'permitirEmbarque');
    service.invalidar(null);
    await service.assertPermitido('A', null, DENTRO, 'permitirEmbarque');
    await service.assertPermitido('B', null, DENTRO, 'permitirEmbarque');
    expect(repo.createQueryBuilder).toHaveBeenCalledTimes(8); // 4 carregamentos × 2 queries
  });

  it('bus de invalidação cross-réplica: NODE_ENV=test não abre conexão Redis (pub/sub nulos)', () => {
    service.onModuleInit();
    expect((service as any).pub).toBeNull();
    expect((service as any).sub).toBeNull();
    // invalidar continua funcionando localmente mesmo sem bus
    expect(() => service.invalidar('A')).not.toThrow();
  });

  it('bus de invalidação: onModuleDestroy é seguro sem conexão', async () => {
    await expect(service.onModuleDestroy()).resolves.toBeUndefined();
  });

  it('mensagem do bus invalida o cache local desta réplica (mesma via de invalidarLocal)', async () => {
    qb.getMany.mockResolvedValue([cerca()]);
    await service.assertPermitido('A', null, DENTRO, 'permitirEmbarque');
    // simula o handler de 'message' do canal Redis
    (service as any).invalidarLocal('A');
    await service.assertPermitido('A', null, DENTRO, 'permitirEmbarque');
    expect(repo.createQueryBuilder).toHaveBeenCalledTimes(4);
  });
});
