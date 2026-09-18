import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { GeofenceRulesService } from './geofence-rules.service';
import { Geofence, GeofenceStatus } from './entities/geofence.entity';
import { MetricsService } from '../observability/metrics.service';

// ── ETAPA 10 (Comitê Enterprise) — bus de invalidação de cache cross-réplica.
// ioredis é mockado; NODE_ENV é forçado p/ fora de 'test' só neste arquivo para
// exercitar o caminho de conexão (a suíte inteira roda com NODE_ENV=test → sem
// abrir socket).

const publishMock = jest.fn().mockResolvedValue(1);
const subscribeMock = jest.fn().mockResolvedValue(1);
const quitMock = jest.fn().mockResolvedValue('OK');
const handlers: Record<string, ((...a: any[]) => void)[]> = {};

jest.mock('ioredis', () => {
  const ctor = jest.fn().mockImplementation(() => ({
    on: (ev: string, cb: (...a: any[]) => void) => { (handlers[ev] ??= []).push(cb); },
    subscribe: subscribeMock,
    publish: publishMock,
    quit: quitMock,
  }));
  return { __esModule: true, default: ctor };
});

const POLI = [
  { lat: -23.556, lng: -46.64 }, { lat: -23.556, lng: -46.63 },
  { lat: -23.546, lng: -46.63 }, { lat: -23.546, lng: -46.64 },
];
const DENTRO = { lat: -23.551, lng: -46.635 };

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
  select: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(), getMany: jest.fn().mockResolvedValue([cerca()]),
};
const repo = { createQueryBuilder: jest.fn(() => qb) };
const metrics = {
  startGeofenceRuleEval: jest.fn(() => () => undefined),
  observeGeofenceRulesLoaded: jest.fn(), incGeofenceActionBlocked: jest.fn(),
  incGeofenceCacheOp: jest.fn(),
};

describe('GeofenceRulesService — bus de invalidação de cache (Redis pub/sub)', () => {
  let service: GeofenceRulesService;
  const prevEnv = process.env.NODE_ENV;

  beforeEach(async () => {
    process.env.NODE_ENV = 'development'; // habilita o caminho de conexão
    for (const k of Object.keys(handlers)) delete handlers[k];
    publishMock.mockClear(); subscribeMock.mockClear(); quitMock.mockClear();
    qb.select.mockReturnThis(); qb.where.mockReturnThis(); qb.andWhere.mockReturnThis();
    qb.getMany.mockResolvedValue([cerca()]);
    const mod: TestingModule = await Test.createTestingModule({
      providers: [
        GeofenceRulesService,
        { provide: getRepositoryToken(Geofence), useValue: repo },
        { provide: MetricsService, useValue: metrics },
      ],
    }).compile();
    service = mod.get(GeofenceRulesService);
  });
  afterEach(() => { process.env.NODE_ENV = prevEnv; });

  it('onModuleInit abre pub + sub e assina o canal geofence:cache:inval', () => {
    service.onModuleInit();
    expect((service as any).pub).not.toBeNull();
    expect((service as any).sub).not.toBeNull();
    expect(subscribeMock).toHaveBeenCalledWith('geofence:cache:inval');
  });

  it('invalidar(tenant) publica o tenantId no canal e conta bus-out', async () => {
    service.onModuleInit();
    service.invalidar('A');
    await Promise.resolve(); await Promise.resolve();
    expect(publishMock).toHaveBeenCalledWith('geofence:cache:inval', 'A');
    expect(metrics.incGeofenceCacheOp).toHaveBeenCalledWith('bus-out');
  });

  it("invalidar(null) publica '*' (invalidação global de cerca de rede)", async () => {
    service.onModuleInit();
    service.invalidar(null);
    await Promise.resolve();
    expect(publishMock).toHaveBeenCalledWith('geofence:cache:inval', '*');
  });

  it('mensagem recebida no canal invalida o cache local desta réplica e conta bus-in', async () => {
    service.onModuleInit();
    // aquece o cache do tenant A
    await service.assertPermitido('A', null, DENTRO, 'permitirEmbarque');
    const antes = repo.createQueryBuilder.mock.calls.length;
    // outra réplica publicou → o handler 'message' local roda
    const onMessage = handlers['message'][0];
    onMessage('geofence:cache:inval', 'A');
    expect(metrics.incGeofenceCacheOp).toHaveBeenCalledWith('bus-in');
    // próxima avaliação recarrega (cache foi invalidado)
    await service.assertPermitido('A', null, DENTRO, 'permitirEmbarque');
    expect(repo.createQueryBuilder.mock.calls.length).toBeGreaterThan(antes);
  });

  it("mensagem '*' limpa o cache de todos os tenants", async () => {
    service.onModuleInit();
    await service.assertPermitido('A', null, DENTRO, 'permitirEmbarque');
    await service.assertPermitido('B', null, DENTRO, 'permitirEmbarque');
    const antes = repo.createQueryBuilder.mock.calls.length;
    handlers['message'][0]('geofence:cache:inval', '*');
    await service.assertPermitido('A', null, DENTRO, 'permitirEmbarque');
    await service.assertPermitido('B', null, DENTRO, 'permitirEmbarque');
    expect(repo.createQueryBuilder.mock.calls.length).toBe(antes + 4);
  });

  it('mensagem em outro canal é ignorada', async () => {
    service.onModuleInit();
    await service.assertPermitido('A', null, DENTRO, 'permitirEmbarque');
    const antes = repo.createQueryBuilder.mock.calls.length;
    handlers['message'][0]('outro:canal', 'A');
    await service.assertPermitido('A', null, DENTRO, 'permitirEmbarque');
    expect(repo.createQueryBuilder.mock.calls.length).toBe(antes); // cache ainda quente
  });

  it('erro de conexão Redis é logado com debounce, não derruba o serviço', () => {
    const warn = jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);
    service.onModuleInit();
    const onError = handlers['error'][0];
    onError(new Error('ECONNREFUSED'));
    onError(new Error('ECONNREFUSED')); // 2º dentro de 30s → debounced
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('onModuleDestroy fecha pub e sub', async () => {
    service.onModuleInit();
    await service.onModuleDestroy();
    expect(quitMock).toHaveBeenCalledTimes(2);
  });

  it('GEOFENCE_CACHE_BUS_DISABLE=1 mantém o bus desligado mesmo fora de NODE_ENV=test', () => {
    process.env.GEOFENCE_CACHE_BUS_DISABLE = '1';
    service.onModuleInit();
    expect((service as any).pub).toBeNull();
    delete process.env.GEOFENCE_CACHE_BUS_DISABLE;
  });

  it('new Redis() lançando exceção → serviço segue sem bus (pub/sub nulos), não propaga', () => {
    const RedisCtor = jest.requireMock('ioredis').default as jest.Mock;
    RedisCtor.mockImplementationOnce(() => { throw new Error('redis init boom'); });
    const warn = jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);
    expect(() => service.onModuleInit()).not.toThrow();
    expect((service as any).pub).toBeNull();
    expect(warn).toHaveBeenCalled();
  });

  it('podarCache: acima de 5000 entradas remove as expiradas no próximo carregamento', async () => {
    service.onModuleInit();
    const cache: Map<string, { at: number; cercas: unknown[] }> = (service as any).cache;
    for (let i = 0; i < 5001; i++) cache.set(`old-${i}`, { at: Date.now() - 60_000, cercas: [] });
    await service.assertPermitido('novo', null, DENTRO, 'permitirEmbarque'); // dispara this.podarCache()
    expect(cache.has('old-0')).toBe(false); // expirada foi podada
    expect(cache.has('novo')).toBe(true);
  });

  it('publish que rejeita não derruba invalidar() (catch com warn debounced)', async () => {
    publishMock.mockRejectedValueOnce(new Error('publish falhou'));
    const warn = jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);
    service.onModuleInit();
    expect(() => service.invalidar('A')).not.toThrow();
    await Promise.resolve(); await Promise.resolve();
    expect(warn).toHaveBeenCalled();
  });

  it('callbacks inline de conexão: on(error) do sub, retryStrategy e subscribe().catch são resilientes', async () => {
    const RedisCtor = jest.requireMock('ioredis').default as jest.Mock;
    jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);
    subscribeMock.mockRejectedValueOnce(new Error('subscribe falhou'));
    service.onModuleInit();
    // conf passada ao construtor traz o retryStrategy — exercita o backoff
    const conf = RedisCtor.mock.calls.at(-1)![0];
    expect(conf.retryStrategy(1)).toBe(500);
    expect(conf.retryStrategy(100)).toBe(5000);
    // handlers de erro de AMBOS (pub e sub) não propagam
    for (const h of handlers['error'] ?? []) expect(() => h(new Error('x'))).not.toThrow();
    await Promise.resolve(); await Promise.resolve(); // deixa o subscribe().catch rodar
    expect(subscribeMock).toHaveBeenCalled();
  });
});
