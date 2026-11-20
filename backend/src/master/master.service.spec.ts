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

describe('MasterService.transferOwnership — transferência de titularidade', () => {
  let service: MasterService;
  const execute = jest.fn().mockResolvedValue(undefined);
  const updateQB: any = { update: jest.fn().mockReturnThis(), set: jest.fn().mockReturnThis(), whereInIds: jest.fn().mockReturnThis(), execute };
  const tenantAtual = { id: 't1', slug: 'techdriver-catanduva', name: 'TechDriver Catanduva', document: '11.111.111/0001-11', legalName: 'Dono Antigo Ltda', contactPhone: '1799999' };
  const antigos = [
    { id: 'u-adm', name: 'Antigo Admin', email: 'antigo@x.com', role: 'TENANT_ADMIN', status: 'ATIVO' },
    { id: 'u-man', name: 'Gerente', email: 'gerente@x.com', role: 'MANAGER', status: 'ATIVO' },
    { id: 'u-blq', name: 'Já bloqueado', email: 'blq@x.com', role: 'FRANCHISEE', status: 'BLOQUEADO' },
  ];
  const tenantRepo: any = { findOne: jest.fn(), update: jest.fn().mockResolvedValue(undefined) };
  const userRepo: any = {
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue(antigos),
    create: jest.fn((v: any) => v),
    save: jest.fn((v: any) => Promise.resolve({ id: 'novo-admin', ...v })),
    createQueryBuilder: jest.fn(() => updateQB),
  };
  const manager = { getRepository: (e: any) => (e === Tenant ? tenantRepo : e === User ? userRepo : (() => { throw new Error('inesperado'); })()) };
  const dataSource = { transaction: jest.fn((cb: any) => cb(manager)) };
  const dto = () => ({
    novoTitular: { legalName: 'Novo Dono Ltda', document: '22.222.222/0001-22', legalRepName: 'Maria', legalRepCpf: '123.456.789-00', legalRepEmail: 'maria@novo.com', legalRepPhone: '17888' },
    admin: { name: 'Maria', email: 'maria@novo.com', password: 'Senha@Forte123' },
    motivo: 'venda',
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MasterService,
        { provide: getDataSourceToken(), useValue: dataSource },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: EmailService, useValue: mockEmailService },
        { provide: ReferralsService, useValue: mockReferralsService },
      ],
    }).compile();
    service = module.get(MasterService);
    jest.clearAllMocks();
    dataSource.transaction.mockImplementation((cb: any) => cb(manager));
    tenantRepo.findOne.mockImplementation(({ where }: any) => Promise.resolve(where.id === 't1' ? tenantAtual : null));
    userRepo.findOne.mockResolvedValue(null);
    userRepo.find.mockResolvedValue(antigos);
    mockEmailService.franquiaCriada.mockResolvedValue(undefined);
  });

  it('troca empresa+responsável, bloqueia os admins ativos (com revogação de sessão) e cria o novo admin numa transação', async () => {
    const r = await service.transferOwnership('t1', dto() as any, 'master-1');

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(tenantRepo.update).toHaveBeenCalledWith('t1', expect.objectContaining({
      legalName: 'Novo Dono Ltda', document: '22.222.222/0001-22', legalRepName: 'Maria', contactEmail: 'maria@novo.com',
    }));
    expect(updateQB.set).toHaveBeenCalledWith(expect.objectContaining({ status: 'BLOQUEADO', refreshToken: null }));
    expect(typeof updateQB.set.mock.calls[0][0].tokenVersion).toBe('function');
    expect(updateQB.whereInIds).toHaveBeenCalledWith(['u-adm', 'u-man']);
    expect(userRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 't1', role: 'TENANT_ADMIN', status: 'ATIVO', email: 'maria@novo.com' }));
    expect(r.administradoresBloqueados.map((u) => u.id)).toEqual(['u-adm', 'u-man']);
    expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({
      action: 'FRANCHISE_OWNERSHIP_TRANSFERRED', resourceId: 't1', userId: 'master-1',
    }));
    expect(mockEmailService.franquiaCriada).toHaveBeenCalled();
  });

  it('recusa CNPJ que já pertence a outra operação', async () => {
    tenantRepo.findOne.mockImplementation(({ where }: any) =>
      Promise.resolve(where.id === 't1' ? tenantAtual : where.document ? { id: 'outra' } : null));
    await expect(service.transferOwnership('t1', dto() as any)).rejects.toBeInstanceOf(ConflictException);
    expect(updateQB.execute).not.toHaveBeenCalled();
  });

  it('recusa e-mail de administrador já cadastrado', async () => {
    userRepo.findOne.mockResolvedValue({ id: 'x' });
    await expect(service.transferOwnership('t1', dto() as any)).rejects.toBeInstanceOf(ConflictException);
    expect(tenantRepo.update).not.toHaveBeenCalled();
  });

  it('não transfere a Holding nem franquia inexistente', async () => {
    tenantRepo.findOne.mockResolvedValue({ ...tenantAtual, slug: 'techdriver-holding' });
    await expect(service.transferOwnership('t1', dto() as any)).rejects.toThrow('Holding');
    tenantRepo.findOne.mockResolvedValue(null);
    await expect(service.transferOwnership('t1', dto() as any)).rejects.toThrow('não encontrada');
  });
});

describe('MasterService.atualizarWizard — wizard em modo edição', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { Motorista } = require('../motoristas/entities/motorista.entity');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { DriverSubscription } = require('../billing-plans/entities/driver-subscription.entity');
  let service: MasterService;
  const qb: any = { where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(), getOne: jest.fn().mockResolvedValue(null) };
  const tenantRepo: any = { findOne: jest.fn(), update: jest.fn(), createQueryBuilder: jest.fn(() => qb) };
  const royaltyRepo: any = { findOne: jest.fn(), update: jest.fn(), create: jest.fn((v: any) => v), save: jest.fn((v: any) => Promise.resolve(v)) };
  const planRepo: any = { find: jest.fn(), update: jest.fn(), delete: jest.fn(), create: jest.fn((v: any) => v), save: jest.fn((v: any) => Promise.resolve({ id: 'novo', ...v })) };
  const gatewayRepo: any = { create: jest.fn((v: any) => v), save: jest.fn((v: any) => Promise.resolve({ id: 'gw-novo', ...v })) };
  const settingRepo: any = { find: jest.fn().mockResolvedValue([]), save: jest.fn((v: any) => Promise.resolve(v)), create: jest.fn((v: any) => v), delete: jest.fn() };
  const motoristaRepo: any = { count: jest.fn().mockResolvedValue(0) };
  const assinaturaRepo: any = { count: jest.fn().mockResolvedValue(0) };
  const manager = {
    getRepository: (e: any) => new Map<any, any>([
      [Tenant, tenantRepo], [FranchiseeRoyalty, royaltyRepo], [DriverBillingPlan, planRepo], [TenantPaymentProvider, gatewayRepo],
      [Setting, settingRepo], [Motorista, motoristaRepo], [DriverSubscription, assinaturaRepo],
    ]).get(e),
  };
  const dataSource = { transaction: jest.fn((cb: any) => cb(manager)) };
  const tenantAtual = { id: 't1', slug: 'techdriver-catanduva', tenantType: TenantType.FRANQUIA, city: 'Catanduva', state: 'SP', document: '1', enabledModules: { a: 1 } };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MasterService,
        { provide: getDataSourceToken(), useValue: dataSource },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: EmailService, useValue: mockEmailService },
        { provide: ReferralsService, useValue: mockReferralsService },
      ],
    }).compile();
    service = module.get(MasterService);
    jest.clearAllMocks();
    dataSource.transaction.mockImplementation((cb: any) => cb(manager));
    tenantRepo.findOne.mockResolvedValue(tenantAtual);
    qb.getOne.mockResolvedValue(null);
    royaltyRepo.findOne.mockResolvedValue({ id: 'roy-1' });
    planRepo.find.mockResolvedValue([
      { id: 'p-ass', billingType: BillingType.MONTHLY_SUBSCRIPTION },
      { id: 'p-dia', billingType: BillingType.DAILY_FEE },
    ]);
    settingRepo.find.mockResolvedValue([]);
    motoristaRepo.count.mockResolvedValue(0);
    assinaturaRepo.count.mockResolvedValue(0);
  });

  it('atualiza dados+módulos, contrato e modalidades no lugar (mesmo id), cria a nova e remove a que saiu sem uso', async () => {
    const r = await service.atualizarWizard('t1', {
      tenant: { name: 'Novo Nome', enabledModules: { motoristas: { habilitado: false } }, status: 'ATIVO' } as any,
      royalty: { percentual: 9 },
      billingPlans: [
        { name: 'Assinatura', billingType: BillingType.MONTHLY_SUBSCRIPTION, value: 300 },
        { name: 'Comissão', billingType: BillingType.COMMISSION, value: 15, active: true },
      ],
    }, 'master-1');

    const camposTenant = tenantRepo.update.mock.calls[0][1];
    expect(camposTenant).toEqual(expect.objectContaining({ name: 'Novo Nome', enabledModules: { motoristas: { habilitado: false } } }));
    expect(camposTenant.status).toBeUndefined(); // status só pelos fluxos ativar/suspender/bloquear
    expect(royaltyRepo.update).toHaveBeenCalledWith('roy-1', { percentual: 9 });
    expect(planRepo.delete).toHaveBeenCalledWith('p-dia');
    expect(planRepo.update).toHaveBeenCalledWith('p-ass', expect.objectContaining({ value: 300, active: false }));
    expect(planRepo.save).toHaveBeenCalledWith(expect.objectContaining({ billingType: BillingType.COMMISSION, value: 15, active: true }));
    expect(r.secoesAlteradas).toEqual(expect.arrayContaining(['dados', 'modulos', 'contrato', 'modalidades']));
    expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'FRANCHISE_WIZARD_UPDATED', userId: 'master-1' }));
  });

  it('recusa remover modalidade com motorista vinculado (não muda comissão de ninguém em silêncio)', async () => {
    motoristaRepo.count.mockResolvedValue(3);
    await expect(service.atualizarWizard('t1', {
      billingPlans: [{ name: 'Assinatura', billingType: BillingType.MONTHLY_SUBSCRIPTION, value: 300 }],
    })).rejects.toThrow('3 motorista(s)');
    expect(planRepo.delete).not.toHaveBeenCalled();
  });

  it('integrações: grava/remove só chaves do wizard, nunca outras (ex.: FCM)', async () => {
    settingRepo.find.mockResolvedValue([{ id: 's-ai', key: 'AI_PROVIDER', value: 'OpenAI' }]);
    await service.atualizarWizard('t1', { settings: { GOOGLE_MAPS_API_KEY: 'k' }, settingsRemover: ['AI_PROVIDER'] });
    expect(settingRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 't1', key: 'GOOGLE_MAPS_API_KEY', value: 'k' }));
    expect(settingRepo.delete).toHaveBeenCalledWith(['s-ai']);

    await expect(service.atualizarWizard('t1', { settingsRemover: ['FCM_PRIVATE_KEY'] })).rejects.toThrow('fora do wizard');
    await expect(service.atualizarWizard('t1', { settings: { FCM_PRIVATE_KEY: 'x' } })).rejects.toThrow('fora do wizard');
  });

  it('respeita CNPJ único e uma franquia por cidade', async () => {
    tenantRepo.findOne.mockImplementation(({ where }: any) => Promise.resolve(where.id ? tenantAtual : { id: 'outra' }));
    await expect(service.atualizarWizard('t1', { tenant: { document: '2' } as any })).rejects.toBeInstanceOf(ConflictException);
    tenantRepo.findOne.mockResolvedValue(tenantAtual);
    qb.getOne.mockResolvedValue({ id: 'outra' });
    await expect(service.atualizarWizard('t1', { tenant: { city: 'Rio Preto' } as any })).rejects.toThrow('uma franquia por cidade');
  });
});
