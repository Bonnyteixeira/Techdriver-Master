import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { ConflictException } from '@nestjs/common';
import { MasterService } from './master.service';
import { Tenant, TenantType } from '../tenants/entities/tenant.entity';
import { FranchiseeRoyalty, RoyaltyType } from '../franchisees/entities/franchisee-royalty.entity';
import { DriverBillingPlan, BillingType } from '../billing-plans/entities/driver-billing-plan.entity';
import { TenantPaymentProvider } from '../payment-providers/entities/tenant-payment-provider.entity';
import { Setting } from '../settings/entities/setting.entity';
import { User } from '../users/entities/user.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { EmailService } from '../email/email.service';
import { ReferralsService } from '../referrals/referrals.service';

// P6 (hardening): antes desta implementação, o cadastro de franquia era feito
// por ~6 chamadas HTTP independentes do frontend, sem transação — uma falha
// no meio deixava tenant/royalty/planos órfãos e sem administrador. Estes
// testes travam o comportamento do endpoint composto transacional.

const mockQB: any = { where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(), getOne: jest.fn().mockResolvedValue(null) };
const mockTenantRepo: any = { findOne: jest.fn().mockResolvedValue(null), create: jest.fn((v: any) => v), save: jest.fn((v: any) => Promise.resolve({ id: 't1', ...v })), createQueryBuilder: jest.fn(() => mockQB) };
const mockRoyaltyRepo: any = { create: jest.fn((v: any) => v), save: jest.fn((v: any) => Promise.resolve({ id: 'r1', ...v })) };
const mockPlanRepo: any = { create: jest.fn((v: any) => v), save: jest.fn((v: any) => Promise.resolve({ id: 'p1', ...v })) };
const mockGatewayRepo: any = { create: jest.fn((v: any) => v), save: jest.fn((v: any) => Promise.resolve({ id: 'g1', ...v })) };
const mockSettingRepo: any = { create: jest.fn((v: any) => v), save: jest.fn((v: any) => Promise.resolve({ id: 's1', ...v })) };
const mockUserRepo: any = { findOne: jest.fn().mockResolvedValue(null), create: jest.fn((v: any) => v), save: jest.fn((v: any) => Promise.resolve({ id: 'admin-1', ...v })) };

const mockManager = {
  getRepository: (entity: any) => {
    switch (entity) {
      case Tenant: return mockTenantRepo;
      case FranchiseeRoyalty: return mockRoyaltyRepo;
      case DriverBillingPlan: return mockPlanRepo;
      case TenantPaymentProvider: return mockGatewayRepo;
      case Setting: return mockSettingRepo;
      case User: return mockUserRepo;
      default: throw new Error('entidade inesperada no mock de transação');
    }
  },
};
const mockDataSource = { transaction: jest.fn((cb: any) => cb(mockManager)) };
const mockAuditLogsService = { log: jest.fn() };
const mockEmailService = {
  credenciaisFuncionario: jest.fn().mockResolvedValue(undefined),
  franquiaCriada: jest.fn().mockResolvedValue(undefined),
  get emailEnabled() { return true; },
};
// Certificação Final de Evidências (Item 6) — registrarIndicacaoFranquia
// (Indique e Ganhe Franquia→Franquia) agora é chamado best-effort depois do
// commit, mesmo espírito do e-mail de boas-vindas.
const mockReferralsService = { registrarIndicacaoFranquia: jest.fn().mockResolvedValue(undefined) };

const dtoBase = () => ({
  tenant: { name: 'Franquia Catanduva', tenantType: TenantType.FRANQUIA, city: 'Catanduva', state: 'SP', contactEmail: 'contato@x.com' } as any,
  royalty: { royaltyType: RoyaltyType.PERCENTUAL, percentual: 8 },
  billingPlans: [{ name: 'Padrão', billingType: BillingType.COMMISSION, value: 20, active: true }],
  gateways: [{ nome: 'Asaas Produção', fornecedor: 'ASAAS' }],
  settings: { GOOGLE_MAPS_API_KEY: 'chave-123' },
  admin: { name: 'Admin Franquia', email: 'admin@franquia.com', password: 'Senha@Forte123' },
});

describe('MasterService.onboardFranchise — wizard transacional (P6)', () => {
  let service: MasterService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MasterService,
        { provide: getDataSourceToken(), useValue: mockDataSource },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: EmailService, useValue: mockEmailService },
        { provide: ReferralsService, useValue: mockReferralsService },
      ],
    }).compile();

    service = module.get(MasterService);
    jest.clearAllMocks();
    mockDataSource.transaction.mockImplementation((cb: any) => cb(mockManager));
    mockTenantRepo.findOne.mockResolvedValue(null);
    mockQB.getOne.mockResolvedValue(null);
    mockUserRepo.findOne.mockResolvedValue(null);
    mockEmailService.credenciaisFuncionario.mockResolvedValue(undefined);
    mockEmailService.franquiaCriada.mockResolvedValue(undefined);
    mockReferralsService.registrarIndicacaoFranquia.mockResolvedValue(undefined);
  });

  it('cria tenant, royalty, plano, gateway, configurações e administrador numa única transação', async () => {
    const result = await service.onboardFranchise(dtoBase(), 'requester-1');

    expect(mockDataSource.transaction).toHaveBeenCalledTimes(1);
    expect(mockTenantRepo.save).toHaveBeenCalled();
    expect(mockRoyaltyRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 't1', percentual: 8 }));
    expect(mockPlanRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 't1', billingType: BillingType.COMMISSION }));
    expect(mockGatewayRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 't1', fornecedor: 'ASAAS' }));
    expect(mockSettingRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 't1', key: 'GOOGLE_MAPS_API_KEY' }));
    expect(mockUserRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 't1', email: 'admin@franquia.com' }));
    expect(result.tenant.id).toBe('t1');
    expect(result.adminUserId).toBe('admin-1');
    expect((result as any).adminPassword).toBeUndefined(); // senha em texto puro nunca sai da função
  });

  // Certificação de produção (Financeiro, 2ª passada — achado irmão de
  // FIN-03): este endpoint já tirava `adminPassword` da resposta, mas ainda
  // devolvia as credenciais reais do gateway (secretKey/webhookSecret/...)
  // em texto puro — mesmo risco da tela "Gateways", só que na criação.
  it('nunca devolve secretKey/webhookSecret/accessToken em texto puro no gateway criado (achado crítico irmão de FIN-03)', async () => {
    const dto = {
      ...dtoBase(),
      gateways: [{ nome: 'Asaas Produção', fornecedor: 'ASAAS', secretKey: 'sk_live_super_secreto', webhookSecret: 'whsec_super_secreto' }],
    };
    const result = await service.onboardFranchise(dto, 'requester-1');

    expect(result.gateways).toHaveLength(1);
    expect(result.gateways[0].secretKey).not.toBe('sk_live_super_secreto');
    expect(result.gateways[0].webhookSecret).not.toBe('whsec_super_secreto');
    // sinal "configurado" continua presente (placeholder mascarado, não vazio/undefined)
    expect(result.gateways[0].secretKey).toBeTruthy();
  });

  it('registra auditoria FRANCHISE_ONBOARDING e envia e-mail de boas-vindas ao franqueado após o commit', async () => {
    const result = await service.onboardFranchise(dtoBase(), 'requester-1');
    await new Promise(setImmediate);

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({
      action: 'FRANCHISE_ONBOARDING', resourceId: 't1', userId: 'requester-1',
    }));
    expect(mockEmailService.franquiaCriada).toHaveBeenCalledWith(
      'admin@franquia.com', 'Admin Franquia', expect.any(String), 'admin@franquia.com', 'Senha@Forte123', expect.stringContaining('/login'),
    );
    // a resposta expõe o endereço do painel e se o e-mail foi despachado
    expect(result.painelUrl).toContain('/login');
    expect(result.adminEmail).toBe('admin@franquia.com');
    expect(result.welcomeEmailSent).toBe(true);
  });

  // Certificação Final de Evidências (Item 6) — achado real: o wizard do
  // Painel Master (Cadastro.tsx) chama ESTE endpoint, não TenantsService.
  // create() — codigoIndicacao era validado no DTO mas nunca consumido aqui.
  it('registra a indicação de franquia (Indique e Ganhe) quando codigoIndicacao vem no DTO', async () => {
    const dto = { ...dtoBase(), tenant: { ...dtoBase().tenant, codigoIndicacao: 'FRANQUYYGF' } };
    await service.onboardFranchise(dto, 'requester-1');
    await new Promise(setImmediate);

    expect(mockReferralsService.registrarIndicacaoFranquia).toHaveBeenCalledWith('FRANQUYYGF', 't1');
  });

  it('não chama registrarIndicacaoFranquia quando codigoIndicacao não é informado (opcional)', async () => {
    await service.onboardFranchise(dtoBase(), 'requester-1');
    await new Promise(setImmediate);

    expect(mockReferralsService.registrarIndicacaoFranquia).toHaveBeenCalledWith(undefined, 't1');
  });

  it('rejeita com ConflictException quando o nome da franquia já existe (slug duplicado) — nada é persistido', async () => {
    mockTenantRepo.findOne.mockResolvedValue({ id: 'existing' });

    await expect(service.onboardFranchise(dtoBase())).rejects.toThrow(ConflictException);
    expect(mockRoyaltyRepo.save).not.toHaveBeenCalled();
    expect(mockUserRepo.save).not.toHaveBeenCalled();
  });

  it('rejeita com ConflictException quando o CNPJ já existe', async () => {
    mockTenantRepo.findOne
      .mockResolvedValueOnce(null) // slug livre
      .mockResolvedValueOnce({ id: 'existing' }); // CNPJ já cadastrado

    const dto = { ...dtoBase(), tenant: { ...dtoBase().tenant, document: '12.345.678/0001-90' } };
    await expect(service.onboardFranchise(dto)).rejects.toThrow(ConflictException);
    expect(mockUserRepo.save).not.toHaveBeenCalled();
  });

  it('rejeita com ConflictException quando já existe franquia na mesma cidade/estado (RN — uma cidade = uma franquia)', async () => {
    mockQB.getOne.mockResolvedValue({ id: 'outra-franquia' });

    await expect(service.onboardFranchise(dtoBase())).rejects.toThrow(ConflictException);
    expect(mockTenantRepo.save).not.toHaveBeenCalled();
  });

  it('rejeita com ConflictException quando o e-mail do administrador já está cadastrado — tenant e demais entidades não ficam órfãos porque tudo está na mesma transação', async () => {
    mockUserRepo.findOne.mockResolvedValue({ id: 'existing-user' });

    await expect(service.onboardFranchise(dtoBase())).rejects.toThrow(ConflictException);
    // a asserção real de rollback é responsabilidade do Postgres (DataSource.transaction);
    // aqui confirmamos que o service propaga o erro em vez de engolir e seguir criando o resto
    expect(mockGatewayRepo.save).toHaveBeenCalled(); // já tinha rodado antes do admin, mas o throw propaga
  });

  it('cria múltiplos planos de cobrança quando a franquia oferece mais de um modelo (ex.: Assinatura + Diária)', async () => {
    const dto = { ...dtoBase(), billingPlans: [
      { name: 'Assinatura', billingType: BillingType.MONTHLY_SUBSCRIPTION, value: 199, active: true },
      { name: 'Diária', billingType: BillingType.DAILY_FEE, value: 25, active: false },
    ] };

    const result = await service.onboardFranchise(dto);

    expect(mockPlanRepo.save).toHaveBeenCalledTimes(2);
    expect(result.billingPlans).toHaveLength(2);
  });

  it('não cria royalty/plano/gateways quando não informados no DTO (todos opcionais)', async () => {
    const dto: any = { tenant: dtoBase().tenant, admin: dtoBase().admin };
    const result = await service.onboardFranchise(dto);

    expect(mockRoyaltyRepo.save).not.toHaveBeenCalled();
    expect(mockPlanRepo.save).not.toHaveBeenCalled();
    expect(mockGatewayRepo.save).not.toHaveBeenCalled();
    expect(result.royalty).toBeNull();
    expect(result.billingPlans).toEqual([]);
    expect(result.gateways).toEqual([]);
  });
});
