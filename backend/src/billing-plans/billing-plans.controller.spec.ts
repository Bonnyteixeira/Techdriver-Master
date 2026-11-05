import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException } from '@nestjs/common';
import { BillingPlansController } from './billing-plans.controller';
import { BillingPlansService } from './billing-plans.service';
import { DriverBillingPlan } from './entities/driver-billing-plan.entity';
import { DriverSubscription } from './entities/driver-subscription.entity';
import { DiariaStatus } from './entities/driver-daily-payment.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };

const tenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 't1' };
const otherTenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 't2' };
const masterAdmin = { role: Role.MASTER_ADMIN, tenantId: null };

const mockSvc = {
  findActivePlan: jest.fn(),
  createPlan: jest.fn(),
  createSubscription: jest.fn(),
  findSubscriptionsByTenant: jest.fn(),
  calculateCommission: jest.fn(),
  listDiarias: jest.fn(),
  diariaStats: jest.fn(),
  registrarDiaria: jest.fn(),
  marcarDiariaPaga: jest.fn(),
};

const mockPlanRepo = { find: jest.fn(), findOne: jest.fn(), update: jest.fn() };
const mockSubRepo = { find: jest.fn() };
const mockMotoristaRepo = { findOne: jest.fn() };

describe('BillingPlansController', () => {
  let controller: BillingPlansController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [BillingPlansController],
      providers: [
        { provide: BillingPlansService, useValue: mockSvc },
        { provide: getRepositoryToken(DriverBillingPlan), useValue: mockPlanRepo },
        { provide: getRepositoryToken(DriverSubscription), useValue: mockSubRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristaRepo },
      ],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<BillingPlansController>(BillingPlansController);
    jest.clearAllMocks();
  });

  it('findByTenant lista os planos do tenant ordenados por criação desc', async () => {
    mockPlanRepo.find.mockResolvedValue([{ id: 'plan1' }]);
    const result = await controller.findByTenant('t1', tenantAdmin);
    expect(mockPlanRepo.find).toHaveBeenCalledWith({ where: { tenantId: 't1' }, order: { createdAt: 'DESC' } });
    expect(result).toEqual({ success: true, data: [{ id: 'plan1' }] });
  });

  it('findByTenant nega acesso a tenantId de outra franquia', async () => {
    await expect(controller.findByTenant('t1', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    expect(mockPlanRepo.find).not.toHaveBeenCalled();
  });

  it('findActive retorna o plano ativo do tenant', async () => {
    mockSvc.findActivePlan.mockResolvedValue({ id: 'plan1', active: true });
    await expect(controller.findActive('t1', tenantAdmin)).resolves.toEqual({ success: true, data: { id: 'plan1', active: true } });
  });

  it('create cria o plano vinculado ao tenantId da rota', async () => {
    const dto = { model: 'COMMISSION' } as any;
    mockSvc.createPlan.mockResolvedValue({ id: 'plan1', tenantId: 't1', ...dto });
    const result = await controller.create('t1', dto, tenantAdmin);
    expect(mockSvc.createPlan).toHaveBeenCalledWith({ ...dto, tenantId: 't1' });
    expect(result).toEqual({ success: true, message: 'Plano criado com sucesso', data: { id: 'plan1', tenantId: 't1', ...dto } });
  });

  it('create nega criação de plano para outro tenant', async () => {
    await expect(controller.create('t1', {} as any, otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    expect(mockSvc.createPlan).not.toHaveBeenCalled();
  });

  describe('activate', () => {
    it('desativa os outros planos do tenant e ativa o informado', async () => {
      mockPlanRepo.findOne.mockResolvedValue({ id: 'plan1', tenantId: 't1' });
      mockPlanRepo.update.mockResolvedValue(undefined);

      const result = await controller.activate('plan1', tenantAdmin);

      expect(mockPlanRepo.findOne).toHaveBeenCalledWith({ where: { id: 'plan1' } });
      expect(mockPlanRepo.update).toHaveBeenNthCalledWith(1, { tenantId: 't1' }, { active: false });
      expect(mockPlanRepo.update).toHaveBeenNthCalledWith(2, 'plan1', { active: true });
      expect(result).toEqual({ success: true, message: 'Plano ativado com sucesso' });
    });

    it('retorna success=false quando o plano não existe', async () => {
      mockPlanRepo.findOne.mockResolvedValue(null);

      const result = await controller.activate('plan-inexistente', tenantAdmin);

      expect(result).toEqual({ success: false, message: 'Plano não encontrado' });
      expect(mockPlanRepo.update).not.toHaveBeenCalled();
    });

    it('nega ativação de plano de outro tenant — bug de autorização corrigido', async () => {
      mockPlanRepo.findOne.mockResolvedValue({ id: 'plan1', tenantId: 't1' });
      await expect(controller.activate('plan1', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
      expect(mockPlanRepo.update).not.toHaveBeenCalled();
    });

    it('MASTER_ADMIN ativa plano de qualquer tenant', async () => {
      mockPlanRepo.findOne.mockResolvedValue({ id: 'plan1', tenantId: 't1' });
      await expect(controller.activate('plan1', masterAdmin)).resolves.toEqual({ success: true, message: 'Plano ativado com sucesso' });
    });
  });

  describe('subscribe', () => {
    it('converte expiresAt em Date e repassa os campos individualmente + requester', async () => {
      mockSvc.createSubscription.mockResolvedValue({ id: 'sub1' });

      const result = await controller.subscribe({
        driverId: 'd1', planId: 'plan1', expiresAt: '2027-01-01', paymentMethod: 'PIX', installments: 3, meio: 'BOLETO',
      } as any, tenantAdmin);

      expect(mockSvc.createSubscription).toHaveBeenCalledWith('d1', 'plan1', tenantAdmin, new Date('2027-01-01'), 'PIX', 3, 'BOLETO');
      expect(result).toEqual({ success: true, message: 'Assinatura criada', data: { id: 'sub1' } });
    });

    it('repassa undefined quando expiresAt não é informado', async () => {
      mockSvc.createSubscription.mockResolvedValue({ id: 'sub1' });

      await controller.subscribe({ driverId: 'd1', planId: 'plan1' } as any, tenantAdmin);

      expect(mockSvc.createSubscription).toHaveBeenCalledWith('d1', 'plan1', tenantAdmin, undefined, undefined, undefined, undefined);
    });
  });

  it('findSubscriptions lista assinaturas em rede, repassando o requester', async () => {
    mockSvc.findSubscriptionsByTenant.mockResolvedValue([{ id: 'sub1' }]);
    await expect(controller.findSubscriptions(tenantAdmin, 't1')).resolves.toEqual({ success: true, data: [{ id: 'sub1' }] });
    expect(mockSvc.findSubscriptionsByTenant).toHaveBeenCalledWith(tenantAdmin, 't1');
  });

  describe('driverSubscriptions', () => {
    it('lista assinaturas do motorista ordenadas por início desc', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'd1', tenantId: 't1' });
      mockSubRepo.find.mockResolvedValue([{ id: 'sub1' }]);
      const result = await controller.driverSubscriptions('d1', tenantAdmin);
      expect(mockSubRepo.find).toHaveBeenCalledWith({ where: { driverId: 'd1' }, order: { startedAt: 'DESC' } });
      expect(result).toEqual({ success: true, data: [{ id: 'sub1' }] });
    });

    it('nega acesso a assinaturas de motorista de outro tenant', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'd1', tenantId: 't1' });
      await expect(controller.driverSubscriptions('d1', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
      expect(mockSubRepo.find).not.toHaveBeenCalled();
    });
  });

  describe('simulate', () => {
    it('usa rideValue quando informado', async () => {
      mockSvc.calculateCommission.mockResolvedValue({ comissao: 5 });
      await controller.simulate('t1', { rideValue: 50 }, tenantAdmin);
      expect(mockSvc.calculateCommission).toHaveBeenCalledWith('t1', 50);
    });

    it('cai para valorTotal quando rideValue não é informado', async () => {
      mockSvc.calculateCommission.mockResolvedValue({ comissao: 5 });
      await controller.simulate('t1', { valorTotal: 80 }, tenantAdmin);
      expect(mockSvc.calculateCommission).toHaveBeenCalledWith('t1', 80);
    });

    it('usa 0 quando nenhum dos dois é informado', async () => {
      mockSvc.calculateCommission.mockResolvedValue({ comissao: 0 });
      await controller.simulate('t1', {}, tenantAdmin);
      expect(mockSvc.calculateCommission).toHaveBeenCalledWith('t1', 0);
    });

    it('nega simulação para tenant alheio', async () => {
      await expect(controller.simulate('t1', {}, otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    });
  });

  it('listDiarias repassa requester, tenantId e status', async () => {
    mockSvc.listDiarias.mockResolvedValue([{ id: 'dia1' }]);
    await controller.listDiarias(tenantAdmin, 't1', DiariaStatus.PENDENTE);
    expect(mockSvc.listDiarias).toHaveBeenCalledWith(tenantAdmin, 't1', DiariaStatus.PENDENTE);
  });

  it('diariaStats retorna os totais de diária', async () => {
    mockSvc.diariaStats.mockResolvedValue({ pagas: 10, pendentes: 2 });
    await expect(controller.diariaStats(tenantAdmin, 't1')).resolves.toEqual({ success: true, data: { pagas: 10, pendentes: 2 } });
  });

  it('registrarDiaria repassa os campos individualmente do dto + requester', async () => {
    mockSvc.registrarDiaria.mockResolvedValue({ id: 'dia1' });

    const result = await controller.registrarDiaria({
      driverId: 'd1', referenceDate: '2026-07-25', value: 50, status: DiariaStatus.PAGA,
    } as any, tenantAdmin);

    expect(mockSvc.registrarDiaria).toHaveBeenCalledWith('d1', tenantAdmin, '2026-07-25', 50, DiariaStatus.PAGA);
    expect(result).toEqual({ success: true, message: 'Diária registrada com sucesso', data: { id: 'dia1' } });
  });

  it('pagarDiaria confirma o pagamento da diária, repassando o requester', async () => {
    mockSvc.marcarDiariaPaga.mockResolvedValue({ id: 'dia1', status: DiariaStatus.PAGA });
    const result = await controller.pagarDiaria('dia1', tenantAdmin);
    expect(mockSvc.marcarDiariaPaga).toHaveBeenCalledWith('dia1', tenantAdmin);
    expect(result).toEqual({ success: true, message: 'Diária confirmada como paga', data: { id: 'dia1', status: DiariaStatus.PAGA } });
  });
});
