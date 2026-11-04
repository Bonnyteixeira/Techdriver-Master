import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CategoryPricingEngine } from './category-pricing.engine';
import { PricingRulesService } from '../pricing-rules/pricing-rules.service';
import { DynamicFaresService } from '../dynamic-fares/dynamic-fares.service';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { GeofenceRulesService } from '../geofences/geofence-rules.service';

const mockPricing = { calculateFare: jest.fn() };
const mockDynamic: any = {
  calcularAcrescimoTotal: jest.fn(),
  __fixo: 0,
  calcular: jest.fn(async (p: any) => ({
    percentual: await mockDynamic.calcularAcrescimoTotal(p.tenantId, p.at, p.categoriaId),
    fixo: mockDynamic.__fixo ?? 0, regrasCarregadas: 0, regrasAplicadas: 0, modo: 'SOMA',
  })),
};
const mockCustomRepo = { find: jest.fn() };
const mockTenantRepo = { findOne: jest.fn() };
const mockGeofence = { multiplicadorTarifa: jest.fn() };

const cat = (over: Partial<ServiceCategory> = {}): ServiceCategory =>
  ({ id: 'cat-1', baseFare: 5, pricePerKm: 2, pricePerMinute: 0.5, minimumFare: 10, ...over }) as ServiceCategory;

describe('CategoryPricingEngine (CAT-04 — motor único)', () => {
  let engine: CategoryPricingEngine;

  beforeEach(async () => {
    const mod: TestingModule = await Test.createTestingModule({
      providers: [
        CategoryPricingEngine,
        { provide: PricingRulesService, useValue: mockPricing },
        { provide: DynamicFaresService, useValue: mockDynamic },
        { provide: getRepositoryToken(CustomService), useValue: mockCustomRepo },
        { provide: getRepositoryToken(Tenant), useValue: mockTenantRepo },
        { provide: GeofenceRulesService, useValue: mockGeofence },
      ],
    }).compile();
    engine = mod.get(CategoryPricingEngine);
    jest.clearAllMocks();
    mockPricing.calculateFare.mockResolvedValue(null);
    mockDynamic.calcularAcrescimoTotal.mockResolvedValue(0);
    mockDynamic.__fixo = 0;
    mockCustomRepo.find.mockResolvedValue([]);
    mockTenantRepo.findOne.mockResolvedValue(null);
    mockGeofence.multiplicadorTarifa.mockResolvedValue({ multiplicador: 1, cercaId: null });
  });

  it('sem PricingRule usa a categoria (base + km + min) com piso no mínimo', async () => {
    const r = await engine.computeFare({ tenantId: 't', distanceKm: 10, timeMin: 20, category: cat() });
    // 5 + 10*2 + 20*0.5 = 35
    expect(r.tarifaBase).toBe(35);
    expect(r.breakdown.fonte).toBe('CATEGORY');
    expect(r.total).toBe(35);
  });

  it('aplica o piso minimumFare', async () => {
    const r = await engine.computeFare({ tenantId: 't', distanceKm: 0, timeMin: 0, category: cat() });
    expect(r.tarifaBase).toBe(10);
    expect(r.breakdown.minimumApplied).toBe(true);
  });

  it('RN-044 — categoria precificada prevalece sobre a PricingRule ativa (categorias com preços distintos)', async () => {
    mockPricing.calculateFare.mockResolvedValue(42);
    const pop = await engine.computeFare({ tenantId: 't', distanceKm: 10, timeMin: 20, category: cat() });
    const exec = await engine.computeFare({ tenantId: 't', distanceKm: 10, timeMin: 20, category: cat({ id: 'cat-exec', baseFare: 10, pricePerKm: 4 }) });
    expect(pop.tarifaBase).toBe(35);
    expect(exec.tarifaBase).toBe(60);
    expect(pop.breakdown.fonte).toBe('CATEGORY');
    expect(mockPricing.calculateFare).not.toHaveBeenCalled();
  });

  it('RN-044 — categoria sem preço próprio (toda zerada) cai na PricingRule do tenant', async () => {
    mockPricing.calculateFare.mockResolvedValue(42);
    const r = await engine.computeFare({
      tenantId: 't', distanceKm: 10, timeMin: 20,
      category: cat({ baseFare: 0, pricePerKm: 0, pricePerMinute: 0, minimumFare: 0 }),
    });
    expect(r.tarifaBase).toBe(42);
    expect(r.breakdown.fonte).toBe('PRICING_RULE');
  });

  it('sem categoria usa a PricingRule ativa do tenant', async () => {
    mockPricing.calculateFare.mockResolvedValue(42);
    const r = await engine.computeFare({ tenantId: 't', distanceKm: 10, timeMin: 20, category: null });
    expect(r.tarifaBase).toBe(42);
    expect(r.breakdown.fonte).toBe('PRICING_RULE');
  });

  it('RN-044 — franquia de km/min incluída: só cobra o que passa dela', async () => {
    const r = await engine.computeFare({
      tenantId: 't', distanceKm: 10, timeMin: 20,
      category: cat({ includedDistanceKm: 3, includedTimeMinutes: 5 } as Partial<ServiceCategory>),
    });
    // 5 + (10-3)*2 + (20-5)*0.5 = 5 + 14 + 7.5 = 26.5
    expect(r.tarifaBase).toBe(26.5);
    expect(r.breakdown.distanceCharge).toBe(14);
    expect(r.breakdown.timeCharge).toBe(7.5);
    expect(r.breakdown.includedDistanceKm).toBe(3);
    expect(r.breakdown.includedTimeMinutes).toBe(5);
  });

  it('RN-044 — corrida dentro da franquia paga só a bandeirada (com piso)', async () => {
    const r = await engine.computeFare({
      tenantId: 't', distanceKm: 2, timeMin: 4,
      category: cat({ minimumFare: 0, includedDistanceKm: 3, includedTimeMinutes: 5 } as Partial<ServiceCategory>),
    });
    expect(r.tarifaBase).toBe(5);
  });

  it('RN-044 — multiplicador da cerca da origem incide na base, antes da dinâmica', async () => {
    mockGeofence.multiplicadorTarifa.mockResolvedValue({ multiplicador: 1.5, cercaId: 'g1' });
    mockDynamic.calcularAcrescimoTotal.mockResolvedValue(10);
    const origem = { lat: -23.5, lng: -46.6 };
    const r = await engine.computeFare({ tenantId: 't', distanceKm: 10, timeMin: 20, category: cat(), origem });
    // base 35 × 1.5 = 52.5 ; +10% = 5.25 ; total 57.75
    expect(r.tarifaBase).toBe(52.5);
    expect(r.taxasAdicionais).toBe(5.25);
    expect(r.total).toBe(57.75);
    expect(r.breakdown.multiplicadorCerca).toBe(1.5);
    expect(r.breakdown.cercaMultiplicadorId).toBe('g1');
    expect(mockGeofence.multiplicadorTarifa).toHaveBeenCalledWith('t', 'cat-1', origem);
  });

  it('RN-044 — sem tarifa base (fonte NONE) não consulta a cerca', async () => {
    const r = await engine.computeFare({ tenantId: 't', distanceKm: 10, timeMin: 20, category: null });
    expect(r.breakdown.multiplicadorCerca).toBe(1);
    expect(mockGeofence.multiplicadorTarifa).not.toHaveBeenCalled();
  });

  it('sem categoria e sem PricingRule → tarifa base 0 (fonte NONE)', async () => {
    const r = await engine.computeFare({ tenantId: 't', distanceKm: 10, timeMin: 20, category: null });
    expect(r.tarifaBase).toBe(0);
    expect(r.breakdown.fonte).toBe('NONE');
  });

  it('tarifa dinâmica é percentual sobre a base (nunca sobre serviços)', async () => {
    mockDynamic.calcularAcrescimoTotal.mockResolvedValue(20);
    mockCustomRepo.find.mockResolvedValue([{ id: 's1', config: { precificacao: { valor: 8 } } }]);
    const r = await engine.computeFare({ tenantId: 't', distanceKm: 10, timeMin: 20, category: cat(), serviceOptionIds: ['s1'] });
    // base 35, +20% = 7 ; serviços 8 ; total 50
    expect(r.taxasAdicionais).toBe(7);
    expect(r.totalServicos).toBe(8);
    expect(r.total).toBe(50);
  });

  it('CAT-01 — serviço restrito a outra categoria é excluído da conta', async () => {
    mockCustomRepo.find.mockResolvedValue([
      { id: 's-livre', config: { precificacao: { valor: 3 } } },
      { id: 's-exec', config: { precificacao: { valor: 9 }, compatibilidade: { categoriasPermitidas: ['cat-exec'] } } },
    ]);
    const r = await engine.computeFare({ tenantId: 't', distanceKm: 4, timeMin: 4, category: cat({ id: 'cat-moto' }), serviceOptionIds: ['s-livre', 's-exec'] });
    expect(r.servicosSolicitados.map((s) => s.id)).toEqual(['s-livre']);
    expect(r.totalServicos).toBe(3);
  });
});
