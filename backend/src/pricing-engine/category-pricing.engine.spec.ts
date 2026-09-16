import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CategoryPricingEngine } from './category-pricing.engine';
import { PricingRulesService } from '../pricing-rules/pricing-rules.service';
import { DynamicFaresService } from '../dynamic-fares/dynamic-fares.service';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { Tenant } from '../tenants/entities/tenant.entity';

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
      ],
    }).compile();
    engine = mod.get(CategoryPricingEngine);
    jest.clearAllMocks();
    mockPricing.calculateFare.mockResolvedValue(null);
    mockDynamic.calcularAcrescimoTotal.mockResolvedValue(0);
    mockDynamic.__fixo = 0;
    mockCustomRepo.find.mockResolvedValue([]);
    mockTenantRepo.findOne.mockResolvedValue(null);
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

  it('com PricingRule ativa, a categoria NÃO entra na tarifa base', async () => {
    mockPricing.calculateFare.mockResolvedValue(42);
    const r = await engine.computeFare({ tenantId: 't', distanceKm: 10, timeMin: 20, category: cat() });
    expect(r.tarifaBase).toBe(42);
    expect(r.breakdown.fonte).toBe('PRICING_RULE');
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
