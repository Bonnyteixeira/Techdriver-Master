import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CustomServicesService, periodoDashboard } from './custom-services.service';
import { CustomService } from './entities/custom-service.entity';
import { CustomServiceCategory } from './entities/custom-service-category.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Role } from '../roles/roles.enum';

// RN-QA-010: isolamento multi-tenant em Serviços Personalizados — achado real de
// auditoria (controller inteiro sem @Roles nem checagem de tenant).

const franquiaA = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const franquiaB = { sub: 'u2', role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const matriz = { sub: 'u3', role: Role.MASTER_ADMIN, tenantId: null };

const mockRepo = { findOne: jest.fn(), save: jest.fn(), create: jest.fn((x: any) => x), update: jest.fn(), delete: jest.fn(), createQueryBuilder: jest.fn(), manager: { query: jest.fn().mockResolvedValue([]) } };
const mockCategoryRepo = { findOne: jest.fn(), save: jest.fn(), create: jest.fn((x: any) => x), update: jest.fn(), delete: jest.fn() };
const mockTenantRepo = { findOne: jest.fn() };
const mockAudit = { log: jest.fn() };
const mockNotifications = { notifyWithPush: jest.fn().mockResolvedValue({}) };

describe('CustomServicesService — isolamento multi-tenant (RN-QA-010)', () => {
  let service: CustomServicesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CustomServicesService,
        { provide: getRepositoryToken(CustomService), useValue: mockRepo },
        { provide: getRepositoryToken(CustomServiceCategory), useValue: mockCategoryRepo },
        { provide: getRepositoryToken(Tenant), useValue: mockTenantRepo },
        { provide: AuditLogsService, useValue: mockAudit },
        { provide: NotificationsService, useValue: mockNotifications },
      ],
    }).compile();

    service = module.get<CustomServicesService>(CustomServicesService);
    jest.clearAllMocks();
    mockRepo.update.mockResolvedValue({ affected: 1 });
    mockTenantRepo.findOne.mockResolvedValue(null);
  });

  it('create nega criação em tenant diferente do requester', async () => {
    await expect(service.create('tenant-B', {} as any, franquiaA)).rejects.toThrow(ForbiddenException);
    expect(mockRepo.save).not.toHaveBeenCalled();
  });

  it('get com requester nega acesso a serviço de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 's1', tenantId: 'tenant-A', config: {} });
    await expect(service.get('s1', franquiaB)).rejects.toThrow(ForbiddenException);
  });

  it('update nega edição de serviço de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 's1', tenantId: 'tenant-A', config: {} });
    await expect(service.update('s1', {} as any, franquiaB)).rejects.toThrow(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('remove nega exclusão de serviço de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 's1', tenantId: 'tenant-A', config: {} });
    await expect(service.remove('s1', franquiaB)).rejects.toThrow(ForbiddenException);
    expect(mockRepo.delete).not.toHaveBeenCalled();
  });

  it('MASTER_ADMIN opera em qualquer tenant', async () => {
    mockRepo.save.mockResolvedValue({ id: 's1', tenantId: 'tenant-B' });
    await expect(service.create('tenant-B', {} as any, matriz)).resolves.toBeDefined();
  });

  it('lança NotFoundException quando o serviço não existe', async () => {
    mockRepo.findOne.mockResolvedValue(null);
    await expect(service.get('ghost')).rejects.toThrow(NotFoundException);
  });

  // TD-A04 — list/resumo/listCategories exigem requester e são fail-closed
  describe('leituras escopadas (TD-A04)', () => {
    const buildQB = (rows: any[]) => {
      const qb: any = {};
      ['where', 'andWhere', 'orderBy', 'addOrderBy'].forEach((m) => (qb[m] = jest.fn().mockReturnValue(qb)));
      qb.getMany = jest.fn().mockResolvedValue(rows);
      return qb;
    };

    it('list de franquia trava no próprio tenant, ignorando ?tenantId de outra', async () => {
      const qb = buildQB([{ id: 's1', tenantId: 'tenant-A' }]);
      mockRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);
      await service.list(franquiaA as any, 'tenant-B');
      expect(qb.where).toHaveBeenCalledWith('s.tenant_id = :tenantId', { tenantId: 'tenant-A' });
    });

    it('list de franquia SEM tenant no token é negada (fail-closed)', async () => {
      await expect(service.list({ sub: 'x', role: Role.FRANCHISEE, tenantId: null } as any)).rejects.toThrow(ForbiddenException);
    });

    it('resumo de franquia B não vê receita agregada da franquia A', async () => {
      const qb = buildQB([{ id: 's1', tenantId: 'tenant-B', status: 'ATIVO', receita: 100, utilizacao: 1, config: {} }]);
      mockRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);
      await service.resumo(franquiaB as any);
      expect(qb.where).toHaveBeenCalledWith('s.tenant_id = :tenantId', { tenantId: 'tenant-B' });
    });

    it('Master sem ?tenantId enxerga a rede inteira', async () => {
      const qb = buildQB([]);
      mockRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);
      await service.list(matriz as any);
      expect(qb.where).not.toHaveBeenCalled();
    });
  });

  // Missão Enterprise Gold Final (achado J) — busca paginada real pro
  // seletor "Selecione o Serviço" (ServicoConfigShell/Distribuição
  // Financeira). Mesmo isolamento multi-tenant de TD-A04, nunca confiando
  // num `?tenantId=` de fora nem num `limit` absurdo vindo da query string.
  describe('search — busca paginada real (achado J)', () => {
    const buildPaginatedQB = (rows: any[], total: number) => {
      const qb: any = {};
      ['where', 'andWhere', 'orderBy'].forEach((m) => (qb[m] = jest.fn().mockReturnValue(qb)));
      qb.take = jest.fn().mockReturnValue(qb);
      qb.skip = jest.fn().mockReturnValue(qb);
      qb.getManyAndCount = jest.fn().mockResolvedValue([rows, total]);
      return qb;
    };

    it('trava no próprio tenant da franquia, ignorando ?tenantId de outra (mesma regra de list())', async () => {
      const qb = buildPaginatedQB([{ id: 's1', tenantId: 'tenant-A' }], 1);
      mockRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);
      await service.search(franquiaA as any, 'tenant-B', {});
      expect(qb.andWhere).toHaveBeenCalledWith('s.tenant_id = :tenantId', { tenantId: 'tenant-A' });
    });

    it('aplica ILIKE por nome só quando "q" é informado', async () => {
      const qb = buildPaginatedQB([], 0);
      mockRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);
      await service.search(matriz as any, undefined, { q: 'Pet' });
      expect(qb.andWhere).toHaveBeenCalledWith('s.nome ILIKE :q', { q: '%Pet%' });
    });

    it('sem "q", não filtra por nome', async () => {
      const qb = buildPaginatedQB([], 0);
      mockRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);
      await service.search(matriz as any, undefined, {});
      expect(qb.andWhere).not.toHaveBeenCalledWith(expect.stringContaining('nome ILIKE'), expect.anything());
    });

    it('limit é travado num teto (nunca confia num valor vindo da query string)', async () => {
      const qb = buildPaginatedQB([], 0);
      mockRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);
      await service.search(matriz as any, undefined, { limit: 999999 });
      expect(qb.take).toHaveBeenCalledWith(100);
    });

    it('limit/offset ausentes caem no default (30/0)', async () => {
      const qb = buildPaginatedQB([], 0);
      mockRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);
      await service.search(matriz as any, undefined, {});
      expect(qb.take).toHaveBeenCalledWith(30);
      expect(qb.skip).toHaveBeenCalledWith(0);
    });

    it('devolve {data, total} reais (COUNT do Postgres, não o tamanho da página)', async () => {
      const qb = buildPaginatedQB([{ id: 's1' }, { id: 's2' }], 137);
      mockRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);
      const result = await service.search(matriz as any, undefined, {});
      expect(result).toEqual({ data: [{ id: 's1' }, { id: 's2' }], total: 137 });
    });
  });

  // CAT-01 — listAvailableForPassenger filtra pela compatibilidade REAL
  // (config.compatibilidade.categoriasPermitidas), nunca pelo agrupamento visual.
  describe('listAvailableForPassenger (CAT-01)', () => {
    const buildQB = (rows: any[]) => {
      const qb: any = {};
      ['where', 'andWhere', 'orderBy'].forEach((m) => (qb[m] = jest.fn().mockReturnValue(qb)));
      qb.getMany = jest.fn().mockResolvedValue(rows);
      return qb;
    };

    it('serviço sem restrição aparece em qualquer categoria; serviço restrito só na sua', async () => {
      mockRepo.createQueryBuilder = jest.fn().mockReturnValue(
        buildQB([
          { id: 'livre', categoriaId: 'grupo-visual', config: {} },
          { id: 'exec', categoriaId: 'grupo-visual', config: { compatibilidade: { categoriasPermitidas: ['cat-exec'] } } },
        ]),
      );

      const paraMoto = await service.listAvailableForPassenger('tenant-A', 'cat-moto');
      expect(paraMoto.map((s) => s.id)).toEqual(['livre']);

      const paraExec = await service.listAvailableForPassenger('tenant-A', 'cat-exec');
      expect(paraExec.map((s) => s.id).sort()).toEqual(['exec', 'livre']);
    });

    it('sem categoriaId, um serviço restrito não aparece', async () => {
      mockRepo.createQueryBuilder = jest.fn().mockReturnValue(
        buildQB([{ id: 'exec', config: { compatibilidade: { categoriasPermitidas: ['cat-exec'] } } }]),
      );
      const semCat = await service.listAvailableForPassenger('tenant-A');
      expect(semCat).toEqual([]);
    });
  });

  it("setStatus recusa valor fora do enum com 400 (antes chegava ao Postgres e virava 500)", async () => {
    await expect(service.setStatus("s1", "QUALQUER" as any, franquiaA)).rejects.toThrow(BadRequestException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  describe('modelo simples (preço fixo) + aviso aos motoristas', () => {
    const esperarAvisos = () => new Promise((r) => setImmediate(r));

    it('create grava preço FIXO, disponibilidade AMBOS e rateio herdado; avisa motoristas que ainda não oferecem', async () => {
      mockRepo.save.mockImplementation(async (x: any) => ({ id: 'novo', status: 'ATIVO', ...x }));
      mockRepo.manager.query.mockResolvedValueOnce([{ user_id: 'u-mot-1' }, { user_id: 'u-mot-2' }]);

      const novo = await service.create('tenant-A', { nome: 'Wi-Fi', valor: 8 } as any, franquiaA);
      await esperarAvisos();

      expect(novo).toEqual(expect.objectContaining({
        tenantId: 'tenant-A', disponibilidade: 'AMBOS',
        config: { precificacao: { tipo: 'FIXO', valor: 8 } },
      }));
      const [sql, params] = mockRepo.manager.query.mock.calls[0];
      expect(sql).toContain('NOT EXISTS');
      expect(params).toEqual(['tenant-A', expect.arrayContaining(['ATIVO', 'EM_ANALISE']), 'novo']);
      expect(mockNotifications.notifyWithPush).toHaveBeenCalledTimes(2);
      expect(mockNotifications.notifyWithPush).toHaveBeenCalledWith('u-mot-1', 'tenant-A', 'Novo serviço disponível', expect.stringContaining('Wi-Fi'), 'novo', 'SERVICO_PERSONALIZADO');
    });

    it('serviço criado INATIVO não avisa ninguém', async () => {
      mockRepo.save.mockImplementation(async (x: any) => ({ id: 'novo', ...x }));
      await service.create('tenant-A', { nome: 'Pet', valor: 5, status: 'INATIVO' } as any, franquiaA);
      await esperarAvisos();
      expect(mockNotifications.notifyWithPush).not.toHaveBeenCalled();
    });

    it('update grava só o preço e descarta divisão manual antiga (a divisão segue a modalidade do motorista)', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 's1', tenantId: 'tenant-A', status: 'ATIVO', config: { precificacao: { tipo: 'FIXO', valor: 5 }, distribuicao: { herdarSplitPadrao: false, motorista: 90, franquia: 10 } } });
      await service.update('s1', { valor: 7.5 } as any, franquiaA);
      expect(mockRepo.update).toHaveBeenCalledWith('s1', { config: { precificacao: { tipo: 'FIXO', valor: 7.5 } } });
    });

    it('reativar um serviço (INATIVO → ATIVO) avisa os motoristas; editar um já ativo não', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce({ id: 's1', tenantId: 'tenant-A', status: 'INATIVO', nome: 'Pet', config: {} })
        .mockResolvedValueOnce({ id: 's1', tenantId: 'tenant-A', status: 'ATIVO', nome: 'Pet', config: {} });
      mockRepo.manager.query.mockResolvedValueOnce([{ user_id: 'u-mot-1' }]);
      await service.setStatus('s1', 'ATIVO' as any, franquiaA);
      await esperarAvisos();
      expect(mockNotifications.notifyWithPush).toHaveBeenCalledTimes(1);

      mockNotifications.notifyWithPush.mockClear();
      mockRepo.findOne.mockResolvedValue({ id: 's1', tenantId: 'tenant-A', status: 'ATIVO', nome: 'Pet', config: {} });
      await service.update('s1', { nome: 'Pet friendly' } as any, franquiaA);
      await esperarAvisos();
      expect(mockNotifications.notifyWithPush).not.toHaveBeenCalled();
    });

    it('listComAdesao soma adesão e uso real (2 consultas agregadas, nunca N+1)', async () => {
      const qb: any = {};
      ['where', 'andWhere', 'orderBy', 'addOrderBy'].forEach((m) => (qb[m] = jest.fn().mockReturnValue(qb)));
      qb.getMany = jest.fn().mockResolvedValue([{ id: 's1' }, { id: 's2' }]);
      mockRepo.createQueryBuilder.mockReturnValue(qb);
      mockRepo.manager.query
        .mockResolvedValueOnce([{ service_option_id: 's1', total: '4' }])
        .mockResolvedValueOnce([{ servico_id: 's1', corridas: '3', receita: '24.00', ultimo: new Date('2026-12-01T10:00:00Z') }]);
      const r = await service.listComAdesao(franquiaA);
      expect(r).toEqual([
        { id: 's1', motoristasAceitaram: 4, corridas30d: 3, receita30d: 24, ultimoUso: '2026-12-01T10:00:00.000Z' },
        { id: 's2', motoristasAceitaram: 0, corridas30d: 0, receita30d: 0, ultimoUso: null },
      ]);
      expect(mockRepo.manager.query).toHaveBeenCalledTimes(2);
    });
  });

  describe('dashboard', () => {
    it('franquia fica travada no próprio tenant (ignora ?tenantId de outra) e não recebe ranking de franquias', async () => {
      mockRepo.manager.query.mockReset();
      mockRepo.manager.query
        .mockResolvedValueOnce([{ corridas: 4, usos: 5, receita: 40, motorista: 32, franquia: 8, corridas_ant: 2, receita_ant: 20 }])
        .mockResolvedValueOnce([{ total: 10 }])
        .mockResolvedValueOnce([
          { inicio: '2026-12-19', servico: null, corridas: 0, receita: 0 },
          { inicio: '2026-12-20', servico: 'wifi', corridas: 3, receita: 24 },
          { inicio: '2026-12-20', servico: 'pet', corridas: 1, receita: 16 },
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ ativos: 8, com_servico: 2 }]);
      const d = await service.dashboard(franquiaA, 'tenant-B', { de: '2026-12-19', ate: '2026-12-20' });
      for (const [, params] of mockRepo.manager.query.mock.calls) expect(params[0]).toBe('tenant-A');
      expect(mockRepo.manager.query).toHaveBeenCalledTimes(5);
      // fim exclusivo e período anterior de mesmo tamanho
      expect(mockRepo.manager.query.mock.calls[0][1]).toEqual(['tenant-A', '2026-12-19', '2026-12-21', '2026-12-17']);
      expect(d).toEqual(expect.objectContaining({
        de: '2026-12-19', ate: '2026-12-20', granularidade: 'dia', visao: 'FRANQUIA',
        receita: 40, receitaMotoristas: 32, receitaFranquia: 8, corridasComServico: 4,
        ticketMedio: 10, percentualCorridas: 40, variacaoReceita: 100, variacaoCorridas: 100, adesaoMotoristas: 25, porFranquia: [],
        serie: [
          { inicio: '2026-12-19', corridas: 0, receita: 0, porServico: {} },
          { inicio: '2026-12-20', corridas: 4, receita: 40, porServico: { wifi: 24, pet: 16 } },
        ],
      }));
    });

    it('Matriz sem franquia vê a rede inteira com ranking por franquia; período longo agrupa por mês', async () => {
      mockRepo.manager.query.mockReset();
      mockRepo.manager.query.mockResolvedValue([]);
      const d = await service.dashboard(matriz, undefined, { de: '2026-01-01', ate: '2026-12-31' });
      expect(mockRepo.manager.query).toHaveBeenCalledTimes(6);
      expect(mockRepo.manager.query.mock.calls[0][1][0]).toBeNull();
      expect(d).toEqual(expect.objectContaining({ visao: 'REDE', granularidade: 'mes', receita: 0, ticketMedio: 0, variacaoReceita: null }));
      mockRepo.manager.query.mockResolvedValue([]);
    });

    it('recusa datas inválidas, invertidas ou período acima de 1 ano', () => {
      expect(() => periodoDashboard('2026-13-01')).toThrow(BadRequestException);
      expect(() => periodoDashboard('2026-02-30')).toThrow(BadRequestException);
      expect(() => periodoDashboard('2026-12-20', '2026-12-01')).toThrow('data inicial');
      expect(() => periodoDashboard('2025-01-01', '2026-12-31')).toThrow('1 ano');
      expect(periodoDashboard('2026-12-01', '2026-12-31')).toEqual({ de: '2026-12-01', ate: '2027-01-01', dias: 31 });
      expect(periodoDashboard(undefined, '2026-12-31').de).toBe('2026-12-02');
    });
  });
});
