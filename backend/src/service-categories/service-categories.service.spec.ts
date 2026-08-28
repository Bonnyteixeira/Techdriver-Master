import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { ServiceCategoriesService } from './service-categories.service';
import { ServiceCategory } from './entities/service-category.entity';
import { Role } from '../roles/roles.enum';

// Governança Matriz × Franqueado nas categorias de corrida.
const master = { role: Role.MASTER_ADMIN, tenantId: null };
const franqA = { role: Role.TENANT_ADMIN, tenantId: 'A' };

const mockRepo: any = {
  create: jest.fn((v) => v),
  save: jest.fn((v) => Promise.resolve({ id: 'cat1', ...v })),
  findOne: jest.fn(),
  update: jest.fn().mockResolvedValue(undefined),
  delete: jest.fn().mockResolvedValue(undefined),
  find: jest.fn().mockResolvedValue([]),
};

describe('ServiceCategoriesService — governança de tenant', () => {
  let service: ServiceCategoriesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ServiceCategoriesService,
        { provide: getRepositoryToken(ServiceCategory), useValue: mockRepo },
      ],
    }).compile();
    service = module.get(ServiceCategoriesService);
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('franqueado cria SEMPRE no próprio tenant, ignorando dto.tenantId de outra franquia', async () => {
      await service.create({ name: 'Econ', tenantId: 'B' } as any, franqA);
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'A' }));
    });

    it('Matriz cria na franquia informada (dto.tenantId)', async () => {
      await service.create({ name: 'Econ', tenantId: 'B' } as any, master);
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'B' }));
    });

    it('Matriz sem tenant alvo → 400', async () => {
      await expect(service.create({ name: 'Econ' } as any, master)).rejects.toThrow(BadRequestException);
    });
  });

  describe('update / toggleActive / remove — só o dono (ou Matriz)', () => {
    it('franqueado NÃO edita categoria de outra franquia', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'cat1', tenantId: 'B' });
      await expect(service.update('cat1', { name: 'X' }, franqA)).rejects.toThrow(ForbiddenException);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it('franqueado edita a própria', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'cat1', tenantId: 'A' });
      await service.update('cat1', { name: 'X', tenantId: 'B' } as any, franqA);
      // tenantId nunca é propagado no update
      expect(mockRepo.update).toHaveBeenCalledWith('cat1', expect.not.objectContaining({ tenantId: expect.anything() }));
    });

    it('Matriz edita a de qualquer franquia', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'cat1', tenantId: 'B' });
      await service.update('cat1', { name: 'X' }, master);
      expect(mockRepo.update).toHaveBeenCalled();
    });

    it('franqueado NÃO remove categoria de outra franquia', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'cat1', tenantId: 'B' });
      await expect(service.remove('cat1', franqA)).rejects.toThrow(ForbiddenException);
      expect(mockRepo.delete).not.toHaveBeenCalled();
    });

    it('franqueado remove a própria', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'cat1', tenantId: 'A' });
      await service.remove('cat1', franqA);
      expect(mockRepo.delete).toHaveBeenCalledWith('cat1');
    });
  });

  it('chamada sem requester (interna/legada) não aplica governança', async () => {
    await service.create({ name: 'Econ', tenantId: 'X' } as any);
    expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'X' }));
  });
});
