import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CustomServicesService } from './custom-services.service';
import { CustomService } from './entities/custom-service.entity';
import { CustomServiceCategory } from './entities/custom-service-category.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

// RN-QA-010: isolamento multi-tenant em Serviços Personalizados — achado real de
// auditoria (controller inteiro sem @Roles nem checagem de tenant).

const franquiaA = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const franquiaB = { sub: 'u2', role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const matriz = { sub: 'u3', role: Role.MASTER_ADMIN, tenantId: null };

const mockRepo = { findOne: jest.fn(), save: jest.fn(), create: jest.fn((x: any) => x), update: jest.fn(), delete: jest.fn(), createQueryBuilder: jest.fn() };
const mockCategoryRepo = { findOne: jest.fn(), save: jest.fn(), create: jest.fn((x: any) => x), update: jest.fn(), delete: jest.fn() };
const mockTenantRepo = { findOne: jest.fn() };
const mockAudit = { log: jest.fn() };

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
      ['where', 'andWhere', 'orderBy'].forEach((m) => (qb[m] = jest.fn().mockReturnValue(qb)));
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
});
