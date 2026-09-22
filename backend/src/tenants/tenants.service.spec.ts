import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { TenantsService } from './tenants.service';
import { Tenant, TenantStatus, TenantType } from './entities/tenant.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { SiemService } from '../siem/siem.service';
import { UsersService } from '../users/users.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

// P5 (hardening): antes desta sessão não existia nenhum teste pra
// TenantsService. Cobre os dois achados críticos da auditoria — regra "uma
// cidade = uma franquia" (doc/BUSINESS_RULES.md §4) ausente, e suspensão de
// franquia não invalidando sessões já emitidas.

const mockQB: any = {
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  getOne: jest.fn().mockResolvedValue(null),
  getCount: jest.fn().mockResolvedValue(0),
  getMany: jest.fn().mockResolvedValue([]),
  skip: jest.fn().mockReturnThis(),
  take: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
};

const mockRepo: any = {
  findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue(mockQB),
};
const mockSiem = { emit: jest.fn() };
const mockUsersService = { invalidateRefreshTokensByTenant: jest.fn() };
const mockServiceCategoriesRepo: any = { count: jest.fn().mockResolvedValue(1) };
const mockAuditLogsService = { log: jest.fn().mockResolvedValue(undefined) };

describe('TenantsService — P5 (multi-tenant real)', () => {
  let service: TenantsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TenantsService,
        { provide: getRepositoryToken(Tenant), useValue: mockRepo },
        { provide: getRepositoryToken(ServiceCategory), useValue: mockServiceCategoriesRepo },
        { provide: SiemService, useValue: mockSiem },
        { provide: UsersService, useValue: mockUsersService },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
      ],
    }).compile();

    service = module.get(TenantsService);
    jest.clearAllMocks();
    mockRepo.createQueryBuilder.mockReturnValue(mockQB);
    mockQB.getOne.mockResolvedValue(null);
    mockUsersService.invalidateRefreshTokensByTenant.mockResolvedValue(undefined);
    mockServiceCategoriesRepo.count.mockResolvedValue(1);
    mockAuditLogsService.log.mockResolvedValue(undefined);
  });

  describe('regra "uma cidade = uma franquia" (create/update)', () => {
    const dto = { name: 'Franquia SP Centro', tenantType: TenantType.FRANQUIA, city: 'São Paulo', state: 'SP' } as any;

    it('cria franquia normalmente quando a cidade ainda não tem franquia', async () => {
      mockRepo.findOne.mockResolvedValue(null); // sem slug duplicado
      mockQB.getOne.mockResolvedValue(null); // sem franquia na cidade
      mockRepo.create.mockImplementation((v: any) => v);
      mockRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 't1', ...v }));

      await expect(service.create(dto)).resolves.toBeDefined();
    });

    it('rejeita criar uma segunda franquia na mesma cidade/estado', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockQB.getOne.mockResolvedValue({ id: 'existing', city: 'São Paulo', state: 'SP' });

      await expect(service.create(dto)).rejects.toThrow(ConflictException);
      expect(mockRepo.save).not.toHaveBeenCalled();
    });

    it('comparação de cidade é case-insensitive', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockQB.getOne.mockResolvedValue({ id: 'existing' });

      await expect(service.create({ ...dto, city: 'SÃO PAULO' })).rejects.toThrow(ConflictException);
      expect(mockQB.andWhere).toHaveBeenCalledWith('LOWER(tenant.city) = LOWER(:city)', { city: 'SÃO PAULO' });
    });

    it('não aplica a regra para unidade PRÓPRIA ou White Label (só FRANQUIA compete pelo território)', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((v: any) => v);
      mockRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 't1', ...v }));

      await service.create({ ...dto, tenantType: TenantType.PROPRIA });
      expect(mockQB.getOne).not.toHaveBeenCalled();
    });

    it('não aplica a regra quando cidade/estado não foram informados', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((v: any) => v);
      mockRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 't1', ...v }));

      await service.create({ name: 'Franquia sem cidade', tenantType: TenantType.FRANQUIA } as any);
      expect(mockQB.getOne).not.toHaveBeenCalled();
    });

    it('update() rejeita mudar a cidade de uma franquia para uma cidade já ocupada por outra', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 't1', city: 'Campinas', state: 'SP', tenantType: TenantType.FRANQUIA });
      mockQB.getOne.mockResolvedValue({ id: 'outra-franquia' });

      await expect(service.update('t1', { city: 'São Paulo', state: 'SP' } as any)).rejects.toThrow(ConflictException);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it('update() exclui a própria franquia da checagem de conflito (não conflita consigo mesma)', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 't1', city: 'São Paulo', state: 'SP', tenantType: TenantType.FRANQUIA });
      mockQB.getOne.mockResolvedValue(null);
      mockRepo.update.mockResolvedValue({ affected: 1 });

      await service.update('t1', { name: 'Novo nome' } as any);
      expect(mockQB.andWhere).toHaveBeenCalledWith('tenant.id != :excludeId', { excludeId: 't1' });
    });

    it('converte violação de índice único do banco (23505, corrida de concorrência) em ConflictException', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockQB.getOne.mockResolvedValue(null); // passou na checagem em código...
      mockRepo.create.mockImplementation((v: any) => v);
      mockRepo.save.mockRejectedValue(Object.assign(new Error('duplicate'), { code: '23505', constraint: 'idx_tenants_uma_cidade_uma_franquia' }));

      await expect(service.create(dto)).rejects.toThrow(ConflictException);
    });

    // Fechamento pra produção (2026-09-22) — achado real de concorrência
    // reproduzido ao vivo (Passo 2, teste 3): 2 POST /master/tenants
    // simultâneos com o MESMO nome (mesmo slug) passam os dois pelo
    // pre-check de slug (que só existe pro caso não-concorrente) antes de
    // qualquer um commitar; o que perde a corrida batia na constraint de
    // slug sem tratamento — 500 cru em vez de ConflictException.
    it('converte violação de slug (23505, corrida de concorrência) em ConflictException', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockQB.getOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((v: any) => v);
      mockRepo.save.mockRejectedValue(Object.assign(new Error('duplicate'), { code: '23505', constraint: 'UQ_2310ecc5cb8be427097154b18fc' }));

      await expect(service.create(dto)).rejects.toThrow(ConflictException);
      await expect(service.create(dto)).rejects.toThrow('Já existe uma operação com este nome.');
    });
  });

  describe('suspend / block — invalidação real de sessão (P5 — hardening)', () => {
    it('suspend() muda o status e invalida os refresh tokens de todos os usuários do tenant', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 't1', status: TenantStatus.ATIVO });

      await service.suspend('t1', 'inadimplência');

      expect(mockRepo.update).toHaveBeenCalledWith('t1', expect.objectContaining({ status: TenantStatus.SUSPENSO }));
      expect(mockUsersService.invalidateRefreshTokensByTenant).toHaveBeenCalledWith('t1');
    });

    it('block() muda o status e invalida os refresh tokens de todos os usuários do tenant', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 't1', status: TenantStatus.ATIVO });

      await service.block('t1', 'fraude confirmada');

      expect(mockRepo.update).toHaveBeenCalledWith('t1', expect.objectContaining({ status: TenantStatus.BLOQUEADO }));
      expect(mockUsersService.invalidateRefreshTokensByTenant).toHaveBeenCalledWith('t1');
    });

    it('lança NotFoundException ao suspender tenant inexistente', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.suspend('inexistente', 'x')).rejects.toThrow(NotFoundException);
      expect(mockUsersService.invalidateRefreshTokensByTenant).not.toHaveBeenCalled();
    });
  });

  // Auditoria do módulo Franquias: "ativar franquia = torná-la operável no
  // app do passageiro". Uma franquia ATIVO sem cidade some da tela de
  // Localização; sem categoria ativa o passageiro escolhe a cidade mas não
  // solicita corrida. activate() passou a bloquear os dois casos.
  describe('activate() — franquia só ativa se estiver operável no app', () => {
    it('bloqueia ativar FRANQUIA sem cidade/estado', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 't1', tenantType: TenantType.FRANQUIA, status: TenantStatus.PENDENTE, city: '', state: '' });
      await expect(service.activate('t1')).rejects.toThrow(/cidade e o estado/i);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it('bloqueia ativar FRANQUIA sem nenhuma categoria de corrida ativa', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 't1', tenantType: TenantType.FRANQUIA, status: TenantStatus.PENDENTE, city: 'Catanduva', state: 'SP' });
      mockServiceCategoriesRepo.count.mockResolvedValue(0);
      await expect(service.activate('t1')).rejects.toThrow(/categoria de corrida ativa/i);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it('ativa FRANQUIA com cidade + categoria e registra auditoria', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 't1', tenantType: TenantType.FRANQUIA, status: TenantStatus.PENDENTE, city: 'Catanduva', state: 'SP' });
      mockServiceCategoriesRepo.count.mockResolvedValue(2);

      await service.activate('t1', 'user-master');

      expect(mockRepo.update).toHaveBeenCalledWith('t1', expect.objectContaining({ status: TenantStatus.ATIVO, suspensionReason: null }));
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'TENANT_ACTIVATED', resourceId: 't1', userId: 'user-master' }));
    });

    it('não aplica as checagens de operabilidade a unidade PRÓPRIA / White Label', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 't1', tenantType: TenantType.PROPRIA, status: TenantStatus.SUSPENSO, city: '', state: '' });
      mockServiceCategoriesRepo.count.mockResolvedValue(0);

      await service.activate('t1');

      expect(mockRepo.update).toHaveBeenCalledWith('t1', expect.objectContaining({ status: TenantStatus.ATIVO }));
    });
  });

  describe('getActivationReadiness / markUnderReview (homologação)', () => {
    it('readiness lista o que falta pra FRANQUIA (sem cidade, sem categoria)', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 't1', tenantType: TenantType.FRANQUIA, city: '', state: '' });
      mockServiceCategoriesRepo.count.mockResolvedValue(0);

      const r = await service.getActivationReadiness('t1');
      expect(r.ready).toBe(false);
      expect(r.missing).toHaveLength(2);
      expect(r.checks).toEqual({ cidadeEstado: false, categoriaAtiva: false });
    });

    it('readiness ok quando FRANQUIA tem cidade + categoria', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 't1', tenantType: TenantType.FRANQUIA, city: 'Catanduva', state: 'SP' });
      mockServiceCategoriesRepo.count.mockResolvedValue(1);
      const r = await service.getActivationReadiness('t1');
      expect(r).toEqual({ ready: true, missing: [], checks: { cidadeEstado: true, categoriaAtiva: true } });
    });

    it('PRÓPRIA sempre pronta (não passa pelo checklist)', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 't1', tenantType: TenantType.PROPRIA, city: '', state: '' });
      expect(await service.getActivationReadiness('t1')).toEqual({ ready: true, missing: [], checks: {} });
    });

    it('markUnderReview move PENDENTE → EM_ANALISE e audita', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 't1', tenantType: TenantType.FRANQUIA, status: TenantStatus.PENDENTE, city: 'Catanduva', state: 'SP' });
      mockServiceCategoriesRepo.count.mockResolvedValue(1);

      const r = await service.markUnderReview('t1', 'user-franqueado');

      expect(mockRepo.update).toHaveBeenCalledWith('t1', { status: TenantStatus.EM_ANALISE });
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'TENANT_HOMOLOGATION_REQUESTED' }));
      expect(r.readiness.ready).toBe(true);
    });

    it('markUnderReview recusa franquia já ATIVO', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 't1', tenantType: TenantType.FRANQUIA, status: TenantStatus.ATIVO });
      await expect(service.markUnderReview('t1')).rejects.toThrow(/status ATIVO/);
    });

    it('markUnderReview recusa unidade PRÓPRIA', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 't1', tenantType: TenantType.PROPRIA, status: TenantStatus.PENDENTE });
      await expect(service.markUnderReview('t1')).rejects.toThrow(/só se aplica a franquias/i);
    });
  });
});
