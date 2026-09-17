import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AdminCargosService } from './admin-cargos.service';
import { AdminCargo } from './entities/admin-cargo.entity';
import { User } from '../users/entities/user.entity';

const mockCargoRepo = {
  createQueryBuilder: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};

const mockUsersRepo = { count: jest.fn() };

describe('AdminCargosService', () => {
  let service: AdminCargosService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminCargosService,
        { provide: getRepositoryToken(AdminCargo), useValue: mockCargoRepo },
        { provide: getRepositoryToken(User), useValue: mockUsersRepo },
      ],
    }).compile();

    service = module.get<AdminCargosService>(AdminCargosService);
    jest.clearAllMocks();
  });

  // Achado real (Auditoria Enterprise Platinum): UpdateAdminCargoDto herdava
  // tenantId de CreateAdminCargoDto e o service fazia repo.update(id, {...dto})
  // sem nenhuma proteção — reproduzido ao vivo, um PATCH com tenantId movia o
  // cargo pra outro tenant silenciosamente.
  it('update() nunca move o cargo de tenant, mesmo se tenantId vier no payload', async () => {
    mockCargoRepo.findOne.mockResolvedValue({ id: 'c1', tenantId: 'tenant-a', nome: 'Cargo X' });
    mockCargoRepo.update.mockResolvedValue(undefined);

    await service.update('c1', { nome: 'Cargo X', tenantId: 'tenant-b' } as any);

    expect(mockCargoRepo.update).toHaveBeenCalledWith('c1', { nome: 'Cargo X' });
  });

  // Achado real: não havia FK nem checagem nenhuma entre users.cargo_id e
  // admin_cargos — excluir um cargo em uso deixava usuários com cargoId
  // órfão (reproduzido ao vivo). Agora bloqueia com 409.
  it('remove() bloqueia a exclusão quando algum usuário ainda usa o cargo', async () => {
    mockCargoRepo.findOne.mockResolvedValue({ id: 'c1', tenantId: 'tenant-a' });
    mockUsersRepo.count.mockResolvedValue(2);

    await expect(service.remove('c1')).rejects.toThrow(ConflictException);
    expect(mockCargoRepo.delete).not.toHaveBeenCalled();
  });

  it('remove() exclui normalmente quando nenhum usuário usa o cargo', async () => {
    mockCargoRepo.findOne.mockResolvedValue({ id: 'c1', tenantId: 'tenant-a' });
    mockUsersRepo.count.mockResolvedValue(0);
    mockCargoRepo.delete.mockResolvedValue(undefined);

    await service.remove('c1');

    expect(mockCargoRepo.delete).toHaveBeenCalledWith('c1');
  });

  it('findOne() lança NotFoundException se o cargo não existir', async () => {
    mockCargoRepo.findOne.mockResolvedValue(null);
    await expect(service.findOne('inexistente')).rejects.toThrow(NotFoundException);
  });

  describe('list', () => {
    it('filtra por tenantId quando informado', async () => {
      const qb = { orderBy: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), getMany: jest.fn().mockResolvedValue([]) };
      mockCargoRepo.createQueryBuilder.mockReturnValue(qb);
      await service.list('tenant-a');
      expect(qb.where).toHaveBeenCalledWith('c.tenant_id = :tenantId', { tenantId: 'tenant-a' });
    });

    it('lista todos os cargos quando tenantId não é informado', async () => {
      const qb = { orderBy: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), getMany: jest.fn().mockResolvedValue([{ id: 'c1' }]) };
      mockCargoRepo.createQueryBuilder.mockReturnValue(qb);
      const result = await service.list();
      expect(qb.where).not.toHaveBeenCalled();
      expect(result).toEqual([{ id: 'c1' }]);
    });
  });

  describe('create', () => {
    it('cria o cargo vinculado ao tenant informado', async () => {
      const dto = { nome: 'Supervisor', permissoesPadrao: {} } as any;
      mockCargoRepo.create.mockReturnValue({ ...dto, tenantId: 'tenant-a' });
      mockCargoRepo.save.mockResolvedValue({ id: 'c1', ...dto, tenantId: 'tenant-a' });

      const result = await service.create('tenant-a', dto);

      expect(mockCargoRepo.create).toHaveBeenCalledWith({ ...dto, tenantId: 'tenant-a' });
      expect(result).toEqual({ id: 'c1', ...dto, tenantId: 'tenant-a' });
    });
  });

  describe('duplicate', () => {
    it('cria uma cópia do cargo com novo nome e sem id/datas originais', async () => {
      mockCargoRepo.findOne.mockResolvedValue({ id: 'c1', tenantId: 'tenant-a', nome: 'Supervisor', createdAt: new Date(), updatedAt: new Date() });
      mockCargoRepo.create.mockImplementation((v: any) => v);
      mockCargoRepo.save.mockImplementation((v: any) => Promise.resolve({ ...v, id: 'c2' }));

      const result = await service.duplicate('c1');

      expect(result.nome).toBe('Supervisor • Cópia');
      expect(result.id).toBe('c2');
    });
  });
});
