import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PricingRulesService } from './pricing-rules.service';
import { PricingRule } from './entities/pricing-rule.entity';

// RN-QA-004: testes obrigatórios de cálculo de tarifa

const mockRepo = { findOne: jest.fn(), save: jest.fn(), create: jest.fn() };

const makeRule = (overrides: Partial<PricingRule> = {}): Partial<PricingRule> => ({
  id: 'rule-1',
  tenantId: 'tenant-A',
  baseFare: 5.0,
  pricePerKm: 2.0,
  pricePerMinute: 0.5,
  minimumFare: 8.0,
  active: true,
  ...overrides,
});

describe('PricingRulesService — calculateFare (RN-QA-004)', () => {
  let service: PricingRulesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PricingRulesService,
        { provide: getRepositoryToken(PricingRule), useValue: mockRepo },
      ],
    }).compile();

    service = module.get<PricingRulesService>(PricingRulesService);
    jest.clearAllMocks();
  });

  describe('cálculo normal', () => {
    it('5km em 10min: baseFare(5) + km(10) + min(5) = 20.00', async () => {
      mockRepo.findOne.mockResolvedValue(makeRule());
      const fare = await service.calculateFare('tenant-A', 5, 10);
      expect(fare).toBeCloseTo(20.0, 2);
    });

    it('1km em 2min: baseFare(5) + km(2) + min(1) = 8.00 (exato no mínimo)', async () => {
      mockRepo.findOne.mockResolvedValue(makeRule());
      const fare = await service.calculateFare('tenant-A', 1, 2);
      expect(fare).toBeCloseTo(8.0, 2);
    });

    it('resultado nunca abaixo do minimumFare', async () => {
      mockRepo.findOne.mockResolvedValue(makeRule());
      // 0km, 0min → baseFare=5 < minimumFare=8 → deve retornar 8
      const fare = await service.calculateFare('tenant-A', 0, 0);
      expect(fare).toBeGreaterThanOrEqual(8.0);
    });

    it('corrida longa: 20km em 30min = 5 + 40 + 15 = 60.00', async () => {
      mockRepo.findOne.mockResolvedValue(makeRule());
      const fare = await service.calculateFare('tenant-A', 20, 30);
      expect(fare).toBeCloseTo(60.0, 2);
    });
  });

  describe('tarifa mínima', () => {
    it('retorna minimumFare quando tarifa calculada é menor', async () => {
      mockRepo.findOne.mockResolvedValue(makeRule({ minimumFare: 15.0 }));
      // 0.5km em 1min: 5 + 1 + 0.5 = 6.5 < 15
      const fare = await service.calculateFare('tenant-A', 0.5, 1);
      expect(fare).toBeCloseTo(15.0, 2);
    });
  });

  describe('sem regra configurada', () => {
    it('retorna null quando não há regra ativa para o tenant', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const fare = await service.calculateFare('tenant-sem-regra', 10, 15);
      expect(fare).toBeNull();
    });
  });

  describe('isolamento multi-tenant (RN-QA-006)', () => {
    it('regra do tenant-A não vaza para tenant-B', async () => {
      mockRepo.findOne.mockImplementation(({ where }: any) => {
        if (where.tenantId === 'tenant-A') return Promise.resolve(makeRule());
        return Promise.resolve(null);
      });

      const [fareA, fareB] = await Promise.all([
        service.calculateFare('tenant-A', 5, 10),
        service.calculateFare('tenant-B', 5, 10),
      ]);

      expect(fareA).toBeCloseTo(20.0);
      expect(fareB).toBeNull(); // tenant-B sem regra → null (fallback no caller)
    });
  });
});
