import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BillingPlansService } from './billing-plans.service';
import { DriverBillingPlan, BillingType } from './entities/driver-billing-plan.entity';
import { DriverSubscription } from './entities/driver-subscription.entity';
import { DriverDailyPayment } from './entities/driver-daily-payment.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';

// RN-QA-004: testes financeiros obrigatórios

const mockPlanRepo = { findOne: jest.fn(), save: jest.fn(), create: jest.fn() };
const mockSubRepo  = { findOne: jest.fn(), save: jest.fn(), create: jest.fn() };
const mockDiariaRepo = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), createQueryBuilder: jest.fn() };
const mockMotoristaRepo = { findOne: jest.fn(), save: jest.fn(), create: jest.fn() };

const makePlan = (billingType: BillingType, value: number) => ({
  id: 'plan-1',
  tenantId: 'tenant-A',
  billingType,
  value,
  active: true,
});

describe('BillingPlansService — calculateCommission (RN-QA-004)', () => {
  let service: BillingPlansService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BillingPlansService,
        { provide: getRepositoryToken(DriverBillingPlan), useValue: mockPlanRepo },
        { provide: getRepositoryToken(DriverSubscription), useValue: mockSubRepo },
        { provide: getRepositoryToken(DriverDailyPayment), useValue: mockDiariaRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristaRepo },
      ],
    }).compile();

    service = module.get<BillingPlansService>(BillingPlansService);
    jest.clearAllMocks();
  });

  describe('COMMISSION — plano percentual (RN-MON-001)', () => {
    it('15% de comissão sobre R$100 → plataforma=15, motorista=85', async () => {
      mockPlanRepo.findOne.mockResolvedValue(makePlan(BillingType.COMMISSION, 15));
      const result = await service.calculateCommission('tenant-A', 100);
      expect(result.comissaoPlataforma).toBeCloseTo(15);
      expect(result.valorMotorista).toBeCloseTo(85);
    });

    it('20% sobre R$250 → plataforma=50, motorista=200', async () => {
      mockPlanRepo.findOne.mockResolvedValue(makePlan(BillingType.COMMISSION, 20));
      const result = await service.calculateCommission('tenant-A', 250);
      expect(result.comissaoPlataforma).toBeCloseTo(50);
      expect(result.valorMotorista).toBeCloseTo(200);
    });

    it('soma comissao + motorista sempre igual ao valorTotal', async () => {
      mockPlanRepo.findOne.mockResolvedValue(makePlan(BillingType.COMMISSION, 18));
      const valorTotal = 137.50;
      const result = await service.calculateCommission('tenant-A', valorTotal);
      expect(result.comissaoPlataforma + result.valorMotorista).toBeCloseTo(valorTotal, 2);
    });
  });

  describe('DAILY_FEE — taxa diária (comissão zero)', () => {
    it('motorista recebe 100% do valor, comissão=0', async () => {
      mockPlanRepo.findOne.mockResolvedValue(makePlan(BillingType.DAILY_FEE, 30));
      const result = await service.calculateCommission('tenant-A', 200);
      expect(result.comissaoPlataforma).toBe(0);
      expect(result.valorMotorista).toBe(200);
    });
  });

  describe('MONTHLY_SUBSCRIPTION — assinatura mensal (comissão zero)', () => {
    it('motorista recebe 100% do valor, comissão=0', async () => {
      mockPlanRepo.findOne.mockResolvedValue(makePlan(BillingType.MONTHLY_SUBSCRIPTION, 299));
      const result = await service.calculateCommission('tenant-A', 500);
      expect(result.comissaoPlataforma).toBe(0);
      expect(result.valorMotorista).toBe(500);
    });
  });

  describe('HYBRID — híbrido (percentual sobre comissão)', () => {
    it('12% sobre R$180 → plataforma=21.60, motorista=158.40', async () => {
      mockPlanRepo.findOne.mockResolvedValue(makePlan(BillingType.HYBRID, 12));
      const result = await service.calculateCommission('tenant-A', 180);
      expect(result.comissaoPlataforma).toBeCloseTo(21.6, 2);
      expect(result.valorMotorista).toBeCloseTo(158.4, 2);
    });
  });

  describe('Fallback — sem plano ativo (RN-MON-001)', () => {
    it('aplica 20% quando não há plano configurado para o tenant', async () => {
      mockPlanRepo.findOne.mockResolvedValue(null);
      const result = await service.calculateCommission('tenant-sem-plano', 100);
      expect(result.comissaoPlataforma).toBeCloseTo(20);
      expect(result.valorMotorista).toBeCloseTo(80);
    });

    it('fallback 20% com valor fracionado', async () => {
      mockPlanRepo.findOne.mockResolvedValue(null);
      const result = await service.calculateCommission('tenant-sem-plano', 33.33);
      expect(result.comissaoPlataforma).toBeCloseTo(6.666, 2);
      expect(result.valorMotorista).toBeCloseTo(26.664, 2);
    });
  });

  describe('Isolamento multi-tenant (RN-QA-006)', () => {
    it('plano do tenant-A não afeta cálculo do tenant-B', async () => {
      // tenant-A tem plano COMMISSION 15%; tenant-B não tem plano
      mockPlanRepo.findOne.mockImplementation(({ where }: any) => {
        if (where.tenantId === 'tenant-A') return Promise.resolve(makePlan(BillingType.COMMISSION, 15));
        return Promise.resolve(null);
      });

      const [resultA, resultB] = await Promise.all([
        service.calculateCommission('tenant-A', 100),
        service.calculateCommission('tenant-B', 100),
      ]);

      expect(resultA.comissaoPlataforma).toBeCloseTo(15);   // plano do A
      expect(resultB.comissaoPlataforma).toBeCloseTo(20);   // fallback padrão
    });
  });
});
