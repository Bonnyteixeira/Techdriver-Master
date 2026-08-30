import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { ServiceCategoriesService } from './service-categories.service';
import { ServiceCategory } from './entities/service-category.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CategoryPricingEngine } from '../pricing-engine/category-pricing.engine';
import { Role } from '../roles/roles.enum';

// Governança Matriz × Franqueado + soft delete + auditoria nas categorias de corrida.
const master = { role: Role.MASTER_ADMIN, tenantId: null, sub: 'u-m' };
const franqA = { role: Role.TENANT_ADMIN, tenantId: 'A', sub: 'u-a' };

const mockRepo: any = {
  create: jest.fn((v) => v),
  save: jest.fn((v) => Promise.resolve({ id: 'cat1', ...v })),
  findOne: jest.fn(),
  update: jest.fn().mockResolvedValue(undefined),
  softDelete: jest.fn().mockResolvedValue(undefined),
  restore: jest.fn().mockResolvedValue(undefined),
  find: jest.fn().mockResolvedValue([]),
};

const mockDataSource = { query: jest.fn().mockResolvedValue([{ c: 0 }]) };
const mockAudit = { log: jest.fn() };
const mockEngine = { computeFare: jest.fn().mockResolvedValue({ total: 42 }) };

describe('ServiceCategoriesService', () => {
  let service: ServiceCategoriesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ServiceCategoriesService,
        { provide: getRepositoryToken(ServiceCategory), useValue: mockRepo },
        { provide: DataSource, useValue: mockDataSource },
        { provide: AuditLogsService, useValue: mockAudit },
        { provide: CategoryPricingEngine, useValue: mockEngine },
      ],
    }).compile();
    service = module.get(ServiceCategoriesService);
    jest.clearAllMocks();
    mockRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'cat1', ...v }));
    mockDataSource.query.mockResolvedValue([{ c: 0 }]);
  });

  describe('create — governança de tenant + auditoria', () => {
    it('franqueado cria SEMPRE no próprio tenant, ignorando dto.tenantId de outra franquia', async () => {
      mockRepo.findOne.mockResolvedValue(null); // sem nome duplicado
      await service.create({ name: 'Econ', tenantId: 'B' } as any, franqA);
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'A' }));
      expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'SERVICE_CATEGORY_CREATED', tenantId: 'A' }));
    });

    it('Matriz cria na franquia informada (dto.tenantId)', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await service.create({ name: 'Econ', tenantId: 'B' } as any, master);
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'B' }));
    });

    it('Matriz sem tenant alvo → 400', async () => {
      await expect(service.create({ name: 'Econ' } as any, master)).rejects.toThrow(BadRequestException);
    });

    it('nome duplicado no mesmo tenant → 400', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'x', tenantId: 'A', name: 'Econ' });
      await expect(service.create({ name: 'Econ' } as any, franqA)).rejects.toThrow(BadRequestException);
    });

    it('chamada sem requester (interna/legada) não aplica governança', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await service.create({ name: 'Econ', tenantId: 'X' } as any);
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'X' }));
    });
  });

  describe('update / toggleActive — só o dono (ou Matriz)', () => {
    it('franqueado NÃO edita categoria de outra franquia', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'cat1', tenantId: 'B' });
      await expect(service.update('cat1', { name: 'X' }, franqA)).rejects.toThrow(ForbiddenException);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it('franqueado edita a própria e o tenantId nunca é propagado', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce({ id: 'cat1', tenantId: 'A', name: 'Econ' })   // atual
        .mockResolvedValueOnce({ id: 'cat1', tenantId: 'A', name: 'Econ' });  // pós-update
      await service.update('cat1', { name: 'Econ', tenantId: 'B' } as any, franqA);
      expect(mockRepo.update).toHaveBeenCalledWith('cat1', expect.not.objectContaining({ tenantId: expect.anything() }));
      expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'SERVICE_CATEGORY_UPDATED' }));
    });

    it('toggleActive audita ATIVA/DESATIVA', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce({ id: 'cat1', tenantId: 'A', active: true })
        .mockResolvedValueOnce({ id: 'cat1', tenantId: 'A', active: false });
      await service.toggleActive('cat1', franqA);
      expect(mockRepo.update).toHaveBeenCalledWith('cat1', { active: false });
      expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'SERVICE_CATEGORY_DEACTIVATED' }));
    });
  });

  describe('remove — SEMPRE soft delete (CAT-02)', () => {
    it('franqueado NÃO remove categoria de outra franquia', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'cat1', tenantId: 'B' });
      await expect(service.remove('cat1', franqA)).rejects.toThrow(ForbiddenException);
      expect(mockRepo.softDelete).not.toHaveBeenCalled();
    });

    it('soft delete: nunca chama delete físico, seta active=false, chama softDelete e audita com as dependências', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'cat1', tenantId: 'A', name: 'Econ' });
      mockDataSource.query.mockResolvedValue([{ c: 2 }]); // 2 de cada dependência

      const r = await service.remove('cat1', franqA);

      expect(mockRepo.update).toHaveBeenCalledWith('cat1', { active: false });
      expect(mockRepo.softDelete).toHaveBeenCalledWith('cat1');
      expect((mockRepo as any).delete).toBeUndefined();
      expect(r.dependencias.total).toBe(8);
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'SERVICE_CATEGORY_SOFT_DELETED', tenantId: 'A' }),
      );
    });
  });

  describe('restore (CAT-02)', () => {
    it('restaura uma categoria excluída e audita', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce({ id: 'cat1', tenantId: 'A', name: 'Econ', deletedAt: new Date() }) // withDeleted
        .mockResolvedValueOnce(null)  // sem conflito de nome
        .mockResolvedValueOnce({ id: 'cat1', tenantId: 'A', name: 'Econ' }); // pós-restore
      await service.restore('cat1', franqA);
      expect(mockRepo.restore).toHaveBeenCalledWith('cat1');
      expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'SERVICE_CATEGORY_RESTORED' }));
    });

    it('categoria não excluída → 400', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ id: 'cat1', tenantId: 'A', deletedAt: null });
      await expect(service.restore('cat1', franqA)).rejects.toThrow(BadRequestException);
    });
  });

  describe('simulação — sempre pelo motor único (CAT-04)', () => {
    it('simularCategoria escopa a categoria e delega ao engine', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'cat1', tenantId: 'A', baseFare: 5 });
      const r = await service.simularCategoria('cat1', 10, 20, ['s1'], franqA);
      expect(mockEngine.computeFare).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 'A', distanceKm: 10, timeMin: 20, serviceOptionIds: ['s1'] }),
      );
      expect(r).toEqual({ total: 42 });
    });

    it('simularPayload usa uma categoria em memória (sem id) e o tenant da governança', async () => {
      await service.simularPayload({ baseFare: 5, pricePerKm: 2 } as any, 8, 12, undefined, franqA);
      const arg = mockEngine.computeFare.mock.calls[0][0];
      expect(arg.tenantId).toBe('A');
      expect(arg.category.id).toBeUndefined();
    });
  });
});
