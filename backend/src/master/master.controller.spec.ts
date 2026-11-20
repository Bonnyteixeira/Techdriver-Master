import { Test, TestingModule } from '@nestjs/testing';
import { MasterController } from './master.controller';
import { TenantsService } from '../tenants/tenants.service';
import { CitiesService } from '../cities/cities.service';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PassageirosService } from '../passageiros/passageiros.service';
import { CorridasService } from '../corridas/corridas.service';
import { PaymentsService } from '../payments/payments.service';
import { SettingsService } from '../settings/settings.service';
import { BrandingService } from '../branding/branding.service';
import { TenantType } from '../tenants/entities/tenant.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { MasterService } from './master.service';
import { Role } from '../roles/roles.enum';
import { ROLES_KEY } from '../common/decorators/roles.decorator';

const allowGuard = { canActivate: () => true };

const mockTenants = { findAll: jest.fn(), create: jest.fn(), update: jest.fn(), suspend: jest.fn(), block: jest.fn(), activate: jest.fn(), softDelete: jest.fn() };
const mockCities = { getStats: jest.fn(), findAll: jest.fn(), create: jest.fn() };
const mockMoto = { getStats: jest.fn() };
const mockPass = { getStats: jest.fn() };
const mockCorr = { getStats: jest.fn() };
const mockPayments = { getStats: jest.fn() };
const mockSettings = { findAll: jest.fn(), upsertMany: jest.fn() };
const mockBranding = { findByTenantId: jest.fn(), update: jest.fn() };
const mockMasterService = { onboardFranchise: jest.fn() };

describe('MasterController', () => {
  let controller: MasterController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MasterController],
      providers: [
        { provide: TenantsService, useValue: mockTenants },
        { provide: CitiesService, useValue: mockCities },
        { provide: MotoristasService, useValue: mockMoto },
        { provide: PassageirosService, useValue: mockPass },
        { provide: CorridasService, useValue: mockCorr },
        { provide: PaymentsService, useValue: mockPayments },
        { provide: SettingsService, useValue: mockSettings },
        { provide: BrandingService, useValue: mockBranding },
        { provide: MasterService, useValue: mockMasterService },
      ],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<MasterController>(MasterController);
    jest.clearAllMocks();
  });

  describe('dashboard', () => {
    it('agrega estatísticas globais + total de operações (page=1,limit=1 só para pegar o meta.total)', async () => {
      mockMoto.getStats.mockResolvedValue({ total: 10 });
      mockPass.getStats.mockResolvedValue({ total: 20 });
      mockCorr.getStats.mockResolvedValue({ total: 30 });
      mockPayments.getStats.mockResolvedValue({ total: 40 });
      mockCities.getStats.mockResolvedValue({ total: 5 });
      mockTenants.findAll.mockResolvedValue({ data: [], meta: { total: 12 } });

      const result = await controller.dashboard();

      expect(mockTenants.findAll).toHaveBeenCalledWith(undefined, 1, 1);
      // getStats de passageiros resolve escopo por requisitante — `undefined`
      // no lugar dele dava 500 (GET /master/dashboard). Escopo de rede explícito.
      expect(mockPass.getStats).toHaveBeenCalledWith({ role: Role.MASTER_ADMIN, tenantId: null });
      expect(result).toEqual({
        success: true,
        data: {
          totalOperations: 12,
          drivers: { total: 10 },
          passengers: { total: 20 },
          rides: { total: 30 },
          financial: { total: 40 },
          cities: { total: 5 },
        },
      });
    });
  });

  it('tenants repassa filtros e paginação numérica', async () => {
    mockTenants.findAll.mockResolvedValue({ data: [{ id: 't1' }], meta: { total: 1 } });
    const result = await controller.tenants('ATIVO', 2 as any, 10 as any);
    expect(mockTenants.findAll).toHaveBeenCalledWith('ATIVO', 2, 10);
    expect(result).toEqual({ success: true, data: [{ id: 't1' }], meta: { total: 1 } });
  });

  it('createTenant cria a operação', async () => {
    const dto = { name: 'Franquia RJ' } as any;
    mockTenants.create.mockResolvedValue({ id: 't1', ...dto });
    const result = await controller.createTenant(dto);
    expect(mockTenants.create).toHaveBeenCalledWith(dto);
    expect(result).toEqual({ success: true, message: 'Operação criada com sucesso', data: { id: 't1', ...dto } });
  });

  it('updateTenant/suspendTenant/blockTenant/activateTenant/deleteTenant delegam por id', async () => {
    mockTenants.update.mockResolvedValue({ id: 't1' });
    await expect(controller.updateTenant('t1', {} as any, 'u1')).resolves.toEqual({ success: true, message: 'Operação atualizada', data: { id: 't1' } });

    mockTenants.suspend.mockResolvedValue({ id: 't1' });
    await controller.suspendTenant('t1', 'inadimplência');
    expect(mockTenants.suspend).toHaveBeenCalledWith('t1', 'inadimplência');

    mockTenants.block.mockResolvedValue({ id: 't1' });
    await controller.blockTenant('t1', 'fraude');
    expect(mockTenants.block).toHaveBeenCalledWith('t1', 'fraude');

    mockTenants.activate.mockResolvedValue({ id: 't1' });
    await expect(controller.activateTenant('t1', 'user-master')).resolves.toEqual({ success: true, message: 'Operação ativada', data: { id: 't1' } });
    expect(mockTenants.activate).toHaveBeenCalledWith('t1', 'user-master');

    mockTenants.softDelete.mockResolvedValue(undefined);
    await controller.deleteTenant('t1');
    expect(mockTenants.softDelete).toHaveBeenCalledWith('t1');
  });

  describe('franchises — lista todas as operações menos a Holding', () => {
    it('mantém Franquia, Unidade Própria e White Label; tira só a Holding', async () => {
      mockTenants.findAll.mockResolvedValue({
        data: [
          { id: 'h', slug: 'techdriver-holding', tenantType: TenantType.PROPRIA },
          { id: 't1', slug: 'catanduva', tenantType: TenantType.FRANQUIA },
          { id: 't2', slug: 'unidade-propria', tenantType: TenantType.PROPRIA },
          { id: 't3', slug: 'parceiro', tenantType: TenantType.WHITE_LABEL },
        ],
        meta: { total: 4 },
      });

      const result = await controller.franchises(1 as any, 20 as any);

      // Unidade Própria cadastrada pelo wizard sumia da listagem quando o
      // filtro era tenantType=FRANQUIA.
      expect(result.data.map((t: any) => t.id)).toEqual(['t1', 't2', 't3']);
      // A contagem acompanha o filtro: a Holding não entra no "Total de Franquias".
      expect(result.meta).toEqual({ total: 3, totalPages: 1 });
    });

    it('createFranchise força tenantType=FRANQUIA independente do dto', async () => {
      mockTenants.create.mockResolvedValue({ id: 't1', tenantType: TenantType.FRANQUIA });
      const result = await controller.createFranchise({ name: 'X', tenantType: TenantType.WHITE_LABEL } as any);
      expect(mockTenants.create).toHaveBeenCalledWith({ name: 'X', tenantType: TenantType.FRANQUIA });
      expect(result).toEqual({ success: true, message: 'Franquia criada com sucesso', data: { id: 't1', tenantType: TenantType.FRANQUIA } });
    });
  });

  describe('whitelabels — filtra por tenantType=WHITE_LABEL no resultado paginado', () => {
    it('mantém só os tenants do tipo WHITE_LABEL', async () => {
      mockTenants.findAll.mockResolvedValue({
        data: [
          { id: 't1', tenantType: TenantType.WHITE_LABEL },
          { id: 't2', tenantType: TenantType.FRANQUIA },
        ],
        meta: { total: 2 },
      });

      const result = await controller.whitelabels(1 as any, 20 as any);

      expect(result.data).toEqual([{ id: 't1', tenantType: TenantType.WHITE_LABEL }]);
    });

    it('createWhiteLabel força tenantType=WHITE_LABEL independente do dto', async () => {
      mockTenants.create.mockResolvedValue({ id: 't1', tenantType: TenantType.WHITE_LABEL });
      await controller.createWhiteLabel({ name: 'X' } as any);
      expect(mockTenants.create).toHaveBeenCalledWith({ name: 'X', tenantType: TenantType.WHITE_LABEL });
    });
  });

  it('cities repassa state e paginação numérica (sem filtro de tipo/status)', async () => {
    mockCities.findAll.mockResolvedValue({ data: [{ id: 'c1' }], meta: { total: 1 } });
    await controller.cities('SP', 2 as any, 30 as any);
    expect(mockCities.findAll).toHaveBeenCalledWith('SP', undefined, undefined, 2, 30);
  });

  it('createCity cria a cidade', async () => {
    const dto = { name: 'Sorocaba' } as any;
    mockCities.create.mockResolvedValue({ id: 'c1', ...dto });
    const result = await controller.createCity(dto);
    expect(mockCities.create).toHaveBeenCalledWith(dto);
    expect(result).toEqual({ success: true, message: 'Cidade criada com sucesso', data: { id: 'c1', ...dto } });
  });

  it('financial retorna as estatísticas financeiras globais', async () => {
    mockPayments.getStats.mockResolvedValue({ total: 1000 });
    await expect(controller.financial()).resolves.toEqual({ success: true, data: { total: 1000 } });
    expect(mockPayments.getStats).toHaveBeenCalledWith(undefined);
  });

  describe('audit', () => {
    it('retorna a página/limite convertidos e um generatedAt válido', async () => {
      const result = await controller.audit(2 as any, 25 as any);
      expect(result.success).toBe(true);
      expect(result.data.page).toBe(2);
      expect(result.data.limit).toBe(25);
      expect(typeof result.data.generatedAt).toBe('string');
    });
  });

  it('tenantSettings retorna as configurações do tenant informado', async () => {
    mockSettings.findAll.mockResolvedValue({ GOOGLE_MAPS_API_KEY: 'abc' });
    const result = await controller.tenantSettings('t1');
    expect(mockSettings.findAll).toHaveBeenCalledWith('t1');
    expect(result).toEqual({ success: true, data: { GOOGLE_MAPS_API_KEY: 'abc' } });
  });

  // Fechamento pra produção (2026-09-22) — achado real: o handler não tinha
  // @Roles próprio, herdando o default da classe (inclui AUDITOR_ADMIN).
  // AUDITOR_ADMIN é papel de leitura de trilha financeira/SIEM, não de
  // configuração de integrações de tenant — restrito aos mesmos papéis do
  // PUT desta mesma rota (MASTER_ADMIN/SUPER_ADMIN).
  it('tenantSettings (GET) restringe explicitamente a MASTER_ADMIN/SUPER_ADMIN — AUDITOR_ADMIN não pode ler', () => {
    const roles: Role[] = Reflect.getMetadata(ROLES_KEY, MasterController.prototype.tenantSettings);
    expect(roles).toEqual([Role.MASTER_ADMIN, Role.SUPER_ADMIN]);
    expect(roles).not.toContain(Role.AUDITOR_ADMIN);
  });

  it('updateTenantSettings atualiza as configurações de qualquer tenant por ID', async () => {
    mockSettings.upsertMany.mockResolvedValue({ GOOGLE_MAPS_API_KEY: 'nova' });
    const result = await controller.updateTenantSettings('t1', { GOOGLE_MAPS_API_KEY: 'nova' }, 'u1');
    expect(mockSettings.upsertMany).toHaveBeenCalledWith('t1', { GOOGLE_MAPS_API_KEY: 'nova' }, 'u1');
    expect(result).toEqual({ success: true, message: 'Configurações atualizadas', data: { GOOGLE_MAPS_API_KEY: 'nova' } });
  });

  describe('onboardFranchise — wizard transacional (P6 — hardening)', () => {
    it('delega para MasterService.onboardFranchise com o requesterId do token', async () => {
      const dto: any = { tenant: { name: 'Franquia X' }, admin: { name: 'Admin', email: 'a@x.com', password: 'Senha@Forte123' } };
      const criado = { tenant: { id: 't1' }, royalty: null, billingPlans: [], gateways: [], adminUserId: 'u1' };
      mockMasterService.onboardFranchise.mockResolvedValue(criado);

      const result = await controller.onboardFranchise(dto, 'requester-1');

      expect(mockMasterService.onboardFranchise).toHaveBeenCalledWith(dto, 'requester-1');
      expect(result).toEqual({ success: true, message: 'Franquia cadastrada com sucesso', data: criado });
    });
  });
});
