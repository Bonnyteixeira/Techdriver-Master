import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException } from '@nestjs/common';
import { BillingPlansService } from './billing-plans.service';
import { DriverBillingPlan, BillingType } from './entities/driver-billing-plan.entity';
import { DriverSubscription } from './entities/driver-subscription.entity';
import { DriverDailyPayment, DiariaStatus } from './entities/driver-daily-payment.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Role } from '../roles/roles.enum';

const tenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const otherTenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const masterAdmin = { role: Role.MASTER_ADMIN, tenantId: null };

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

    it('plano configurado acima de 100% é limitado a 100% — motorista nunca recebe valor negativo', async () => {
      mockPlanRepo.findOne.mockResolvedValue(makePlan(BillingType.COMMISSION, 150));
      const result = await service.calculateCommission('tenant-A', 100);
      expect(result.comissaoPlataforma).toBe(100);
      expect(result.valorMotorista).toBe(0);
    });

    it('plano configurado negativo é limitado a 0% — plataforma nunca fica negativa', async () => {
      mockPlanRepo.findOne.mockResolvedValue(makePlan(BillingType.COMMISSION, -10));
      const result = await service.calculateCommission('tenant-A', 100);
      expect(result.comissaoPlataforma).toBe(0);
      expect(result.valorMotorista).toBe(100);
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

  describe('isolamento multi-tenant em ações por id (achado real de auditoria)', () => {
    it('createSubscription nega assinatura para motorista de outro tenant', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'd1', tenantId: 'tenant-A' });
      await expect(service.createSubscription('d1', 'plan1', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    });

    it('createSubscription permite quando o tenant bate', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'd1', tenantId: 'tenant-A' });
      mockSubRepo.create.mockReturnValue({ id: 'sub1' });
      mockSubRepo.save.mockResolvedValue({ id: 'sub1' });
      await expect(service.createSubscription('d1', 'plan1', tenantAdmin)).resolves.toBeDefined();
    });

    it('registrarDiaria nega registro para motorista de outro tenant', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'd1', tenantId: 'tenant-A' });
      await expect(service.registrarDiaria('d1', otherTenantAdmin, '2026-01-01', 50)).rejects.toThrow(ForbiddenException);
    });

    it('marcarDiariaPaga nega confirmação de diária de outro tenant', async () => {
      mockDiariaRepo.findOne.mockResolvedValue({ id: 'dia1', tenantId: 'tenant-A', status: 'PENDENTE' });
      await expect(service.marcarDiariaPaga('dia1', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
      expect(mockDiariaRepo.save).not.toHaveBeenCalled();
    });

    it('marcarDiariaPaga permite quando o tenant bate', async () => {
      const diaria = { id: 'dia1', tenantId: 'tenant-A', status: 'PENDENTE' };
      mockDiariaRepo.findOne.mockResolvedValue(diaria);
      mockDiariaRepo.save.mockImplementation((d: any) => Promise.resolve(d));
      const result = await service.marcarDiariaPaga('dia1', tenantAdmin);
      expect(result.status).toBe(DiariaStatus.PAGA);
    });

    it('MASTER_ADMIN passa por qualquer tenant em marcarDiariaPaga', async () => {
      mockDiariaRepo.findOne.mockResolvedValue({ id: 'dia1', tenantId: 'tenant-A', status: 'PENDENTE' });
      mockDiariaRepo.save.mockImplementation((d: any) => Promise.resolve(d));
      await expect(service.marcarDiariaPaga('dia1', masterAdmin)).resolves.toBeDefined();
    });
  });
});
