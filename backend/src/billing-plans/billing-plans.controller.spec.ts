import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BillingPlansController } from './billing-plans.controller';
import { BillingPlansService } from './billing-plans.service';
import { DriverBillingPlan } from './entities/driver-billing-plan.entity';
import { DriverSubscription } from './entities/driver-subscription.entity';
import { DiariaStatus } from './entities/driver-daily-payment.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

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

describe('BillingPlansController', () => {
  let controller: BillingPlansController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [BillingPlansController],
      providers: [
        { provide: BillingPlansService, useValue: mockSvc },
        { provide: getRepositoryToken(DriverBillingPlan), useValue: mockPlanRepo },
        { provide: getRepositoryToken(DriverSubscription), useValue: mockSubRepo },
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
    const result = await controller.findByTenant('t1');
    expect(mockPlanRepo.find).toHaveBeenCalledWith({ where: { tenantId: 't1' }, order: { createdAt: 'DESC' } });
    expect(result).toEqual({ success: true, data: [{ id: 'plan1' }] });
  });

  it('findActive retorna o plano ativo do tenant', async () => {
    mockSvc.findActivePlan.mockResolvedValue({ id: 'plan1', active: true });
    await expect(controller.findActive('t1')).resolves.toEqual({ success: true, data: { id: 'plan1', active: true } });
  });

  it('create cria o plano vinculado ao tenantId da rota', async () => {
    const dto = { model: 'COMMISSION' } as any;
    mockSvc.createPlan.mockResolvedValue({ id: 'plan1', tenantId: 't1', ...dto });
    const result = await controller.create('t1', dto);
    expect(mockSvc.createPlan).toHaveBeenCalledWith({ ...dto, tenantId: 't1' });
    expect(result).toEqual({ success: true, message: 'Plano criado com sucesso', data: { id: 'plan1', tenantId: 't1', ...dto } });
  });

  describe('activate', () => {
    it('desativa os outros planos do tenant e ativa o informado', async () => {
      mockPlanRepo.findOne.mockResolvedValue({ id: 'plan1', tenantId: 't1' });
      mockPlanRepo.update.mockResolvedValue(undefined);

      const result = await controller.activate('plan1');

      expect(mockPlanRepo.findOne).toHaveBeenCalledWith({ where: { id: 'plan1' } });
      expect(mockPlanRepo.update).toHaveBeenNthCalledWith(1, { tenantId: 't1' }, { active: false });
      expect(mockPlanRepo.update).toHaveBeenNthCalledWith(2, 'plan1', { active: true });
      expect(result).toEqual({ success: true, message: 'Plano ativado com sucesso' });
    });

    it('retorna success=false quando o plano não existe', async () => {
      mockPlanRepo.findOne.mockResolvedValue(null);

      const result = await controller.activate('plan-inexistente');

      expect(result).toEqual({ success: false, message: 'Plano não encontrado' });
      expect(mockPlanRepo.update).not.toHaveBeenCalled();
    });
  });

  describe('subscribe', () => {
    it('converte expiresAt em Date e repassa os campos individualmente', async () => {
      mockSvc.createSubscription.mockResolvedValue({ id: 'sub1' });

      const result = await controller.subscribe({
        driverId: 'd1', planId: 'plan1', expiresAt: '2027-01-01', paymentMethod: 'PIX', installments: 3,
      } as any);

      expect(mockSvc.createSubscription).toHaveBeenCalledWith('d1', 'plan1', new Date('2027-01-01'), 'PIX', 3);
      expect(result).toEqual({ success: true, message: 'Assinatura criada', data: { id: 'sub1' } });
    });

    it('repassa undefined quando expiresAt não é informado', async () => {
      mockSvc.createSubscription.mockResolvedValue({ id: 'sub1' });

      await controller.subscribe({ driverId: 'd1', planId: 'plan1' } as any);

      expect(mockSvc.createSubscription).toHaveBeenCalledWith('d1', 'plan1', undefined, undefined, undefined);
    });
  });

  it('findSubscriptions lista assinaturas em rede', async () => {
    mockSvc.findSubscriptionsByTenant.mockResolvedValue([{ id: 'sub1' }]);
    await expect(controller.findSubscriptions('t1')).resolves.toEqual({ success: true, data: [{ id: 'sub1' }] });
  });

  it('driverSubscriptions lista assinaturas do motorista ordenadas por início desc', async () => {
    mockSubRepo.find.mockResolvedValue([{ id: 'sub1' }]);
    const result = await controller.driverSubscriptions('d1');
    expect(mockSubRepo.find).toHaveBeenCalledWith({ where: { driverId: 'd1' }, order: { startedAt: 'DESC' } });
    expect(result).toEqual({ success: true, data: [{ id: 'sub1' }] });
  });

  describe('simulate', () => {
    it('usa rideValue quando informado', async () => {
      mockSvc.calculateCommission.mockResolvedValue({ comissao: 5 });
      await controller.simulate('t1', { rideValue: 50 });
      expect(mockSvc.calculateCommission).toHaveBeenCalledWith('t1', 50);
    });

    it('cai para valorTotal quando rideValue não é informado', async () => {
      mockSvc.calculateCommission.mockResolvedValue({ comissao: 5 });
      await controller.simulate('t1', { valorTotal: 80 });
      expect(mockSvc.calculateCommission).toHaveBeenCalledWith('t1', 80);
    });

    it('usa 0 quando nenhum dos dois é informado', async () => {
      mockSvc.calculateCommission.mockResolvedValue({ comissao: 0 });
      await controller.simulate('t1', {});
      expect(mockSvc.calculateCommission).toHaveBeenCalledWith('t1', 0);
    });
  });

  it('listDiarias repassa tenantId e status', async () => {
    mockSvc.listDiarias.mockResolvedValue([{ id: 'dia1' }]);
    await controller.listDiarias('t1', DiariaStatus.PENDENTE);
    expect(mockSvc.listDiarias).toHaveBeenCalledWith('t1', DiariaStatus.PENDENTE);
  });

  it('diariaStats retorna os totais de diária', async () => {
    mockSvc.diariaStats.mockResolvedValue({ pagas: 10, pendentes: 2 });
    await expect(controller.diariaStats('t1')).resolves.toEqual({ success: true, data: { pagas: 10, pendentes: 2 } });
  });

  it('registrarDiaria repassa os campos individualmente do dto', async () => {
    mockSvc.registrarDiaria.mockResolvedValue({ id: 'dia1' });

    const result = await controller.registrarDiaria({
      driverId: 'd1', referenceDate: '2026-07-25', value: 50, status: DiariaStatus.PAGA,
    } as any);

    expect(mockSvc.registrarDiaria).toHaveBeenCalledWith('d1', '2026-07-25', 50, DiariaStatus.PAGA);
    expect(result).toEqual({ success: true, message: 'Diária registrada com sucesso', data: { id: 'dia1' } });
  });

  it('pagarDiaria confirma o pagamento da diária', async () => {
    mockSvc.marcarDiariaPaga.mockResolvedValue({ id: 'dia1', status: DiariaStatus.PAGA });
    const result = await controller.pagarDiaria('dia1');
    expect(mockSvc.marcarDiariaPaga).toHaveBeenCalledWith('dia1');
    expect(result).toEqual({ success: true, message: 'Diária confirmada como paga', data: { id: 'dia1', status: DiariaStatus.PAGA } });
  });
});
