import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException } from '@nestjs/common';
import { BillingPlansService, scopedTenantId } from './billing-plans.service';
import { DriverBillingPlan, BillingType } from './entities/driver-billing-plan.entity';
import { DriverSubscription, SubscriptionStatus } from './entities/driver-subscription.entity';
import { DriverDailyPayment, DiariaStatus } from './entities/driver-daily-payment.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Role } from '../roles/roles.enum';

const tenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const otherTenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const masterAdmin = { role: Role.MASTER_ADMIN, tenantId: null };

// RN-QA-004: testes financeiros obrigatórios

const mockPlanRepo: any = {
  findOne: jest.fn(), save: jest.fn(), create: jest.fn(), update: jest.fn().mockResolvedValue({ affected: 1 }),
  manager: { transaction: jest.fn() },
};
const mockSubRepo  = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), createQueryBuilder: jest.fn() };

function mockUpdateQueryBuilder() {
  const qb: any = {};
  qb.update = jest.fn().mockReturnValue(qb);
  qb.set = jest.fn().mockReturnValue(qb);
  qb.where = jest.fn().mockReturnValue(qb);
  qb.andWhere = jest.fn().mockReturnValue(qb);
  qb.execute = jest.fn().mockResolvedValue({ affected: 1 });
  return qb;
}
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
    mockPlanRepo.update.mockResolvedValue({ affected: 1 });
    // createPlan() roda dentro de manager.transaction() — mesmo padrão de
    // WalletsService/PaymentsService: o "manager" fake devolve o próprio
    // mockPlanRepo (única entidade envolvida nesta transação).
    mockPlanRepo.manager.transaction.mockImplementation((cb: any) => cb({ getRepository: () => mockPlanRepo }));
  });

  // Certificação de produção (achado real — múltiplos planos "active"): a
  // coluna tem default:true, então criar um 2º/3º plano sem desativar os
  // anteriores deixava mais de um ativo pro mesmo tenant — findActivePlan()
  // (ordem createdAt ASC) ignorava silenciosamente qualquer plano além do
  // mais antigo, mesmo depois de o operador configurar uma comissão nova.
  // T-01 — plano do motorista sempre escopado ao tenant dele.
  describe('findPlanForDriver — escopo de tenant (T-01)', () => {
    it('busca o plano por id E tenant do motorista', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'm1', tenantId: 'tenant-A', billingPlanId: 'plan-x' });
      mockPlanRepo.findOne.mockResolvedValue(null);
      await service.findPlanForDriver('m1');
      expect(mockPlanRepo.findOne).toHaveBeenCalledWith({ where: { id: 'plan-x', tenantId: 'tenant-A' } });
    });
  });

  describe('createPlan — no máximo um plano "active" por tenant (achado crítico)', () => {
    it('cria o primeiro plano do tenant — a desativação prévia roda mas não afeta nenhuma linha (idempotente)', async () => {
      mockPlanRepo.create.mockImplementation((v: any) => v);
      mockPlanRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'plan-1', ...v }));

      await service.createPlan({ tenantId: 'tenant-A', name: 'Padrão', billingType: BillingType.COMMISSION, value: 20 });

      expect(mockPlanRepo.update).toHaveBeenCalledWith({ tenantId: 'tenant-A' }, { active: false });
      expect(mockPlanRepo.save).toHaveBeenCalledWith(expect.objectContaining({ active: true }));
    });

    it('criar um novo plano ATIVO desativa atomicamente os demais do mesmo tenant', async () => {
      mockPlanRepo.create.mockImplementation((v: any) => v);
      mockPlanRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'plan-2', ...v }));

      await service.createPlan({ tenantId: 'tenant-A', name: 'Novo Plano', billingType: BillingType.COMMISSION, value: 15, active: true });

      expect(mockPlanRepo.update).toHaveBeenCalledWith({ tenantId: 'tenant-A' }, { active: false });
      expect(mockPlanRepo.save).toHaveBeenCalledWith(expect.objectContaining({ active: true }));
    });

    it('active omitido usa o default histórico (true) e ainda assim desativa os demais', async () => {
      mockPlanRepo.create.mockImplementation((v: any) => v);
      mockPlanRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'plan-3', ...v }));

      await service.createPlan({ tenantId: 'tenant-A', name: 'Sem active explícito', billingType: BillingType.DAILY_FEE, value: 10 });

      expect(mockPlanRepo.update).toHaveBeenCalledWith({ tenantId: 'tenant-A' }, { active: false });
    });

    it('criar um plano INATIVO nunca desativa os outros (não é o plano corrente)', async () => {
      mockPlanRepo.create.mockImplementation((v: any) => v);
      mockPlanRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'plan-4', ...v }));

      await service.createPlan({ tenantId: 'tenant-A', name: 'Rascunho', billingType: BillingType.COMMISSION, value: 25, active: false });

      expect(mockPlanRepo.update).not.toHaveBeenCalled();
      expect(mockPlanRepo.save).toHaveBeenCalledWith(expect.objectContaining({ active: false }));
    });

    it('desativação nunca vaza pra outro tenant', async () => {
      mockPlanRepo.create.mockImplementation((v: any) => v);
      mockPlanRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'plan-5', ...v }));

      await service.createPlan({ tenantId: 'tenant-B', name: 'Plano B', billingType: BillingType.COMMISSION, value: 18, active: true });

      expect(mockPlanRepo.update).toHaveBeenCalledWith({ tenantId: 'tenant-B' }, { active: false });
      expect(mockPlanRepo.update).not.toHaveBeenCalledWith({ tenantId: 'tenant-A' }, expect.anything());
    });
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
    it('legado (sem secondaryValue): 12% sobre R$180 → plataforma=21.60, motorista=158.40', async () => {
      mockPlanRepo.findOne.mockResolvedValue(makePlan(BillingType.HYBRID, 12));
      const result = await service.calculateCommission('tenant-A', 180);
      expect(result.comissaoPlataforma).toBeCloseTo(21.6, 2);
      expect(result.valorMotorista).toBeCloseTo(158.4, 2);
    });

    // Achado real (pagamentos/carteiras): o wizard grava value = parte fixa
    // (diária reduzida, R$) e secondaryValue = porcentagem reduzida. O cálculo
    // lia value como % — R$ 200 virava 100% e o motorista recebia ZERO.
    it('formato do wizard (R$ 200 fixo + 7,5%): aplica 7,5%, nunca o valor fixo', async () => {
      mockPlanRepo.findOne.mockResolvedValue({ ...makePlan(BillingType.HYBRID, 200), secondaryValue: '7.50' });
      const result = await service.calculateCommission('tenant-A', 100);
      expect(result.comissaoPlataforma).toBe(7.5);
      expect(result.valorMotorista).toBe(92.5);
      expect(result.rateApplied).toBe(7.5);
    });

    it('percentual do híbrido também tem clamp 0..100', async () => {
      mockPlanRepo.findOne.mockResolvedValue({ ...makePlan(BillingType.HYBRID, 50), secondaryValue: 130 });
      const result = await service.calculateCommission('tenant-A', 80);
      expect(result.comissaoPlataforma).toBe(80);
      expect(result.valorMotorista).toBe(0);
    });

    it('split herdado de serviço personalizado usa a mesma porcentagem do híbrido', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'm1', billingPlanId: 'plan-1' });
      mockPlanRepo.findOne.mockResolvedValue({ ...makePlan(BillingType.HYBRID, 200), secondaryValue: 7.5 });
      await expect(service.resolveSplitHerdadoServico('tenant-A', 'm1')).resolves.toEqual({ motoristaPct: 92.5, franquiaPct: 7.5 });
    });

    // Regra do sistema para a receita dos serviços personalizados: segue a
    // modalidade do motorista — Comissão e Híbrido dão à franquia o % acordado;
    // Mensalista e Diarista ficam com 100% do serviço.
    it.each([
      ['Comissão', { ...makePlan(BillingType.COMMISSION, 15) }, { motoristaPct: 85, franquiaPct: 15 }],
      ['Híbrido', { ...makePlan(BillingType.HYBRID, 200), secondaryValue: 10 }, { motoristaPct: 90, franquiaPct: 10 }],
      ['Mensalista', { ...makePlan(BillingType.MONTHLY_SUBSCRIPTION, 300) }, { motoristaPct: 100, franquiaPct: 0 }],
      ['Diarista', { ...makePlan(BillingType.DAILY_FEE, 40) }, { motoristaPct: 100, franquiaPct: 0 }],
    ])('serviço personalizado com motorista %s', async (_rotulo, plano, esperado) => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'm1', billingPlanId: 'plan-1' });
      mockPlanRepo.findOne.mockResolvedValue(plano);
      await expect(service.resolveSplitHerdadoServico('tenant-A', 'm1')).resolves.toEqual(esperado);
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

  describe('calculateCommissionForDriver — modalidade escolhida pelo motorista', () => {
    it('usa o plano do motorista (billingPlanId), não o plano principal do tenant', async () => {
      // motorista escolheu COMMISSION 30%; o principal do tenant é ASSINATURA
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1', billingPlanId: 'plan-driver' });
      mockPlanRepo.findOne.mockImplementation(({ where }: any) => {
        if (where.id === 'plan-driver') return Promise.resolve({ ...makePlan(BillingType.COMMISSION, 30), id: 'plan-driver' });
        return Promise.resolve(makePlan(BillingType.MONTHLY_SUBSCRIPTION, 299)); // principal
      });
      const r = await service.calculateCommissionForDriver('tenant-A', 'mot-1', 100);
      expect(r.billingType).toBe(BillingType.COMMISSION);
      expect(r.comissaoPlataforma).toBeCloseTo(30);
    });

    it('motorista sem plano próprio → cai pro plano principal do tenant', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-2', billingPlanId: null });
      mockPlanRepo.findOne.mockResolvedValue(makePlan(BillingType.COMMISSION, 10));
      const r = await service.calculateCommissionForDriver('tenant-A', 'mot-2', 100);
      expect(r.comissaoPlataforma).toBeCloseTo(10);
    });

    it('sem driverId e sem plano principal → fallback 20%', async () => {
      mockPlanRepo.findOne.mockResolvedValue(null);
      const r = await service.calculateCommissionForDriver('tenant-x', null, 100);
      expect(r.comissaoPlataforma).toBeCloseTo(20);
      expect(r.billingType).toBe('DEFAULT');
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

  // TD-M03: o helper scopedTenantId (consumido por controladoria, liquidacao,
  // operational-dashboard, withdrawals) agora é FAIL-CLOSED.
  describe('scopedTenantId — fail-closed (TD-M03)', () => {
    it('Matriz escolhe o tenant via parâmetro (ou rede toda se omitir)', () => {
      expect(scopedTenantId(masterAdmin as any, 'tenant-X')).toBe('tenant-X');
      expect(scopedTenantId(masterAdmin as any, undefined)).toBeUndefined();
    });

    it('franquia é travada no próprio tenant, ignorando o parâmetro', () => {
      expect(scopedTenantId(tenantAdmin as any, 'tenant-B')).toBe('tenant-A');
    });

    it('franquia SEM tenant vinculado no token → ForbiddenException (não "rede inteira")', () => {
      expect(() => scopedTenantId({ role: Role.FRANCHISEE, tenantId: null } as any, undefined)).toThrow(ForbiddenException);
    });
  });

  describe('isolamento multi-tenant em ações por id (achado real de auditoria)', () => {
    it('createSubscription nega assinatura para motorista de outro tenant', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'd1', tenantId: 'tenant-A' });
      await expect(service.createSubscription('d1', 'plan1', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    });

    it('createSubscription permite quando o tenant bate', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'd1', tenantId: 'tenant-A' });
      mockPlanRepo.findOne.mockResolvedValue({ id: 'plan1', tenantId: 'tenant-A' });
      mockSubRepo.create.mockReturnValue({ id: 'sub1' });
      mockSubRepo.save.mockResolvedValue({ id: 'sub1' });
      await expect(service.createSubscription('d1', 'plan1', tenantAdmin)).resolves.toBeDefined();
    });

    // Certificação de produção (achado real — RN-MON-007): plano de OUTRO
    // tenant nunca pode ser assinado por um motorista, mesmo quando quem chama
    // tem autoridade sobre o motorista (mesmo tenant do requester).
    it('createSubscription nega quando o planId pertence a outro tenant', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'd1', tenantId: 'tenant-A' });
      mockPlanRepo.findOne.mockResolvedValue({ id: 'plan-estrangeiro', tenantId: 'tenant-B' });
      await expect(service.createSubscription('d1', 'plan-estrangeiro', tenantAdmin)).rejects.toThrow(ForbiddenException);
      expect(mockSubRepo.save).not.toHaveBeenCalled();
    });

    it('createSubscription nega quando o planId não existe', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'd1', tenantId: 'tenant-A' });
      mockPlanRepo.findOne.mockResolvedValue(null);
      await expect(service.createSubscription('d1', 'plan-inexistente', tenantAdmin)).rejects.toThrow('Plano de cobrança não encontrado');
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

  describe('atualizarDiariasAtrasadas (Gestão Operacional)', () => {
    it('marca diárias PENDENTE com data passada como ATRASADA, escopado por tenant', async () => {
      const qb = mockUpdateQueryBuilder();
      mockDiariaRepo.createQueryBuilder.mockReturnValue(qb);
      await service.atualizarDiariasAtrasadas('tenant-A');
      expect(qb.set).toHaveBeenCalledWith({ status: DiariaStatus.ATRASADA });
      expect(qb.andWhere).toHaveBeenCalledWith('tenant_id = :tenantId', { tenantId: 'tenant-A' });
      expect(qb.execute).toHaveBeenCalled();
    });
  });

  describe('atualizarInadimplentes (Gestão Operacional)', () => {
    it('marca assinaturas ATIVO vencidas como INADIMPLENTE', async () => {
      const qb = mockUpdateQueryBuilder();
      mockSubRepo.createQueryBuilder.mockReturnValue(qb);
      await service.atualizarInadimplentes();
      expect(qb.set).toHaveBeenCalledWith({ status: SubscriptionStatus.INADIMPLENTE });
      expect(qb.execute).toHaveBeenCalled();
    });
  });

  describe('renovarAssinatura (Gestão Operacional)', () => {
    it('reativa e avança expiresAt em 1 mês a partir de hoje quando já venceu', async () => {
      mockSubRepo.findOne.mockResolvedValue({ id: 'sub1', driverId: 'mot1', expiresAt: new Date('2020-01-01'), status: SubscriptionStatus.INADIMPLENTE });
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot1', tenantId: 'tenant-A' });
      mockSubRepo.save.mockImplementation((s: any) => Promise.resolve(s));

      const result = await service.renovarAssinatura('sub1', tenantAdmin);

      expect(result.status).toBe(SubscriptionStatus.ATIVO);
      expect(result.expiresAt!.getTime()).toBeGreaterThan(Date.now());
    });

    it('nega renovação de assinatura de motorista de outro tenant', async () => {
      mockSubRepo.findOne.mockResolvedValue({ id: 'sub1', driverId: 'mot1' });
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot1', tenantId: 'tenant-A' });
      await expect(service.renovarAssinatura('sub1', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('cancelarAssinatura (Gestão Operacional)', () => {
    it('marca a assinatura como CANCELADO', async () => {
      mockSubRepo.findOne.mockResolvedValue({ id: 'sub1', driverId: 'mot1', status: SubscriptionStatus.ATIVO });
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot1', tenantId: 'tenant-A' });
      mockSubRepo.save.mockImplementation((s: any) => Promise.resolve(s));

      const result = await service.cancelarAssinatura('sub1', tenantAdmin);

      expect(result.status).toBe(SubscriptionStatus.CANCELADO);
    });
  });
});
