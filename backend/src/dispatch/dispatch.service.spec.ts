import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DispatchService, matchDriverCategories, matchDriverServices } from './dispatch.service';
import { DispatchSettings } from './entities/dispatch-settings.entity';
import { DispatchCategoryRule } from './entities/dispatch-category-rule.entity';
import { DispatchModel } from './entities/dispatch-model.entity';
import { Motorista, MotoristaSatus } from '../motoristas/entities/motorista.entity';
import { DriverServiceOption } from '../motoristas/entities/driver-service-option.entity';
import { Veiculo, VeiculoStatus } from '../veiculos/entities/veiculo.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { TrackingService } from '../tracking/tracking.service';

// P3 (hardening): antes desta implementação, nada no backend consumia os
// métodos/raio/exceções configurados — CorridasService.create() nunca
// convocava motorista nenhum. Estes testes travam o comportamento novo do
// motor de matching real (`resolve()`), método a método.

const mockSettingsRepo = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), update: jest.fn() };
const mockRuleRepo = { findOne: jest.fn() };
const mockModelRepo = { find: jest.fn(), save: jest.fn(), create: jest.fn() };
const mockMotoristaRepo = { find: jest.fn() };
const mockVeiculoRepo = { find: jest.fn() };
const mockDriverServiceOptionRepo = { find: jest.fn() };
const mockAudit = { log: jest.fn() };
const mockTracking = { getDriverPositions: jest.fn() };

const motorista = (id: string, overrides: Partial<Motorista> = {}): Partial<Motorista> => ({
  id, tenantId: 'tenant-A', status: MotoristaSatus.ATIVO, rating: 4.5, lastRideAt: null, ...overrides,
});

describe('DispatchService.resolve — Dispatch Engine (P3)', () => {
  let service: DispatchService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DispatchService,
        { provide: getRepositoryToken(DispatchSettings), useValue: mockSettingsRepo },
        { provide: getRepositoryToken(DispatchCategoryRule), useValue: mockRuleRepo },
        { provide: getRepositoryToken(DispatchModel), useValue: mockModelRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristaRepo },
        { provide: getRepositoryToken(Veiculo), useValue: mockVeiculoRepo },
        { provide: getRepositoryToken(DriverServiceOption), useValue: mockDriverServiceOptionRepo },
        { provide: AuditLogsService, useValue: mockAudit },
        { provide: TrackingService, useValue: mockTracking },
      ],
    }).compile();

    service = module.get(DispatchService);
    jest.clearAllMocks();
    mockSettingsRepo.findOne.mockResolvedValue(null); // sem config salva → defaults
    mockSettingsRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'settings-1', ...v }));
    mockSettingsRepo.create.mockImplementation((v: any) => v);
    mockRuleRepo.findOne.mockResolvedValue(null); // sem regra de categoria → usa método do tenant
    mockVeiculoRepo.find.mockResolvedValue([]);
    mockDriverServiceOptionRepo.find.mockResolvedValue([]);
  });

  it('não convoca ninguém quando nenhum motorista tem ping recente (realidade sem app mobile)', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([]);

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

    expect(result.convocados).toEqual([]);
    expect(mockMotoristaRepo.find).not.toHaveBeenCalled();
  });

  it('PROXIMIDADE (default): convoca o motorista elegível mais próximo dentro do raio', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-longe', lat: -23.9, lng: -47.0, onlineSinceMinutes: 10 },
      { driverId: 'd-perto', lat: -23.501, lng: -46.601, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d-longe'), motorista('d-perto')]);

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

    expect(result.metodo).toBe('OFERTA_ABERTA'); // default de DEFAULT_METODOS.metodoAtivo
    expect(result.convocados).toEqual(expect.arrayContaining(['d-perto']));
  });

  it('FILA_ROTATIVA: convoca quem está há mais tempo sem corrida', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { metodoAtivo: 'FILA_ROTATIVA' } });
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-recente', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      { driverId: 'd-antigo', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([
      motorista('d-recente', { lastRideAt: new Date('2026-07-29T00:00:00Z') }),
      motorista('d-antigo', { lastRideAt: new Date('2026-01-01T00:00:00Z') }),
    ]);

    const result = await service.resolve({ tenantId: 'tenant-A' });

    expect(result.metodo).toBe('FILA_ROTATIVA');
    expect(result.convocados).toEqual(['d-antigo']);
  });

  it('FAVORITO: convoca o motorista com a melhor avaliação (fallback de prioridade)', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { metodoAtivo: 'FAVORITO' } });
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-nota-baixa', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      { driverId: 'd-nota-alta', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([
      motorista('d-nota-baixa', { rating: 3.2 }),
      motorista('d-nota-alta', { rating: 4.9 }),
    ]);

    const result = await service.resolve({ tenantId: 'tenant-A' });

    expect(result.convocados).toEqual(['d-nota-alta']);
  });

  it('OFERTA_ABERTA (Leilão): convoca até maxMotoristas mais próximos simultaneamente', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { metodoAtivo: 'OFERTA_ABERTA', ofertaAberta: { maxMotoristas: 2 } } });
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd1', lat: -23.501, lng: -46.601, onlineSinceMinutes: 5 },
      { driverId: 'd2', lat: -23.502, lng: -46.602, onlineSinceMinutes: 5 },
      { driverId: 'd3', lat: -23.9, lng: -47.0, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d1'), motorista('d2'), motorista('d3')]);

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

    expect(result.convocados).toHaveLength(2);
    expect(result.convocados).toEqual(expect.arrayContaining(['d1', 'd2']));
  });

  it('exclui motoristas ocupados em outra corrida quando a exceção não permite múltiplas corridas simultâneas', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-ocupado', lat: -23.501, lng: -46.601, onlineSinceMinutes: 5 },
      { driverId: 'd-livre', lat: -23.9, lng: -47.0, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d-ocupado'), motorista('d-livre')]);

    const result = await service.resolve({
      tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6,
      ocupados: new Set(['d-ocupado']),
    });

    expect(result.convocados).not.toContain('d-ocupado');
  });

  // M-17: motorista ATIVO com CNH vencida sai da fila quando `exigeCnhValida`
  // está ligada (default). Antes esse flag de exceção era só declarativo.
  it('M-17: exclui motorista com CNH vencida (exigeCnhValida default)', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-cnh-ok', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      { driverId: 'd-cnh-vencida', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([
      motorista('d-cnh-ok', { cnhExpiry: new Date(Date.now() + 86400000) as any }),
      motorista('d-cnh-vencida', { cnhExpiry: new Date(Date.now() - 86400000) as any }),
    ]);

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

    expect(result.convocados).toContain('d-cnh-ok');
    expect(result.convocados).not.toContain('d-cnh-vencida');
  });

  // M-18: corrida SEM categoria não exige categoria do veículo — comportamento
  // oficial documentado (rides reais sempre têm categoria). NÃO é bug de Categorias.
  it('M-18: corrida sem categoria convoca motorista mesmo sem match de categoria (comportamento oficial)', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([{ driverId: 'd1', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 }]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d1')]);
    mockVeiculoRepo.find.mockResolvedValue([]); // sem veículo com categoria

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 }); // sem categoriaId

    expect(result.convocados).toContain('d1');
  });

  it('não convoca motorista fora do raio máximo configurado', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', raio: { raioMaximoKm: 5 } });
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-muito-longe', lat: -24.5, lng: -47.6, onlineSinceMinutes: 5 }, // ~140km de distância
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d-muito-longe')]);

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

    expect(result.convocados).toEqual([]);
  });

  it('regra de categoria sobrepõe o método padrão do tenant quando existe e está ativa', async () => {
    mockRuleRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', categoriaId: 'cat-1', metodo: 'FAVORITO', ativo: true });
    mockTracking.getDriverPositions.mockResolvedValue([{ driverId: 'd1', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 }]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d1', { rating: 5 })]);

    const result = await service.resolve({ tenantId: 'tenant-A', categoriaId: 'cat-1' });

    expect(result.metodo).toBe('FAVORITO');
  });

  // Split 2 — Card de Oferta de Corrida: matchDriverCategories()/matchDriverServices().
  describe('matchDriverCategories (função pura)', () => {
    it('corrida sem categoria não filtra ninguém', () => {
      expect(matchDriverCategories(new Set(), null)).toBe(true);
    });
    it('motorista com a categoria da corrida recebe', () => {
      expect(matchDriverCategories(new Set(['cat-go', 'cat-plus', 'cat-black']), 'cat-go')).toBe(true);
    });
    it('motorista sem a categoria da corrida não recebe', () => {
      expect(matchDriverCategories(new Set(['cat-suv']), 'cat-go')).toBe(false);
    });
  });

  describe('matchDriverServices (função pura)', () => {
    it('corrida sem serviços solicitados não filtra ninguém', () => {
      expect(matchDriverServices(new Set(), [])).toBe(true);
      expect(matchDriverServices(new Set(), undefined)).toBe(true);
    });
    it('motorista com TODOS os serviços solicitados recebe', () => {
      expect(matchDriverServices(new Set(['pet', 'cadeirinha']), ['pet', 'cadeirinha'])).toBe(true);
    });
    it('motorista com apenas parte dos serviços solicitados não recebe', () => {
      expect(matchDriverServices(new Set(['pet']), ['pet', 'cadeirinha'])).toBe(false);
    });
  });

  describe('resolve() — filtro real de categoria e serviços aplicado antes de convocar', () => {
    it('só convoca motorista cuja categoria do veículo bate com a da corrida', async () => {
      mockTracking.getDriverPositions.mockResolvedValue([
        { driverId: 'd-go', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
        { driverId: 'd-suv', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      ]);
      mockMotoristaRepo.find.mockResolvedValue([motorista('d-go'), motorista('d-suv')]);
      mockVeiculoRepo.find.mockResolvedValue([
        { motoristaId: 'd-go', serviceCategoryId: 'cat-go', status: VeiculoStatus.ATIVO },
        { motoristaId: 'd-suv', serviceCategoryId: 'cat-suv', status: VeiculoStatus.ATIVO },
      ]);

      const result = await service.resolve({ tenantId: 'tenant-A', categoriaId: 'cat-go' });

      expect(result.convocados).toEqual(['d-go']);
    });

    it('só convoca motorista que possui TODOS os Serviços Personalizados solicitados', async () => {
      mockTracking.getDriverPositions.mockResolvedValue([
        { driverId: 'd-completo', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
        { driverId: 'd-parcial', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      ]);
      mockMotoristaRepo.find.mockResolvedValue([motorista('d-completo'), motorista('d-parcial')]);
      mockDriverServiceOptionRepo.find.mockResolvedValue([
        { driverId: 'd-completo', serviceOptionId: 'pet', active: true },
        { driverId: 'd-completo', serviceOptionId: 'cadeirinha', active: true },
        { driverId: 'd-parcial', serviceOptionId: 'pet', active: true },
      ]);

      const result = await service.resolve({ tenantId: 'tenant-A', serviceOptionIds: ['pet', 'cadeirinha'] });

      expect(result.convocados).toEqual(['d-completo']);
    });

    it('isolamento multi-tenant: só considera veículos/serviços dos motoristas realmente candidatos (filtrados por tenant a montante)', async () => {
      mockTracking.getDriverPositions.mockResolvedValue([
        { driverId: 'd-tenant-a', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      ]);
      mockMotoristaRepo.find.mockResolvedValue([motorista('d-tenant-a', { tenantId: 'tenant-A' })]);
      mockVeiculoRepo.find.mockResolvedValue([{ motoristaId: 'd-tenant-a', serviceCategoryId: 'cat-go', status: VeiculoStatus.ATIVO }]);

      const result = await service.resolve({ tenantId: 'tenant-A', categoriaId: 'cat-go' });

      expect(mockMotoristaRepo.find).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: 'tenant-A' }) }));
      expect(result.convocados).toEqual(['d-tenant-a']);
    });
  });
});
