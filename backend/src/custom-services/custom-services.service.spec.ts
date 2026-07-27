import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { CustomServicesService } from './custom-services.service';
import { CustomService } from './entities/custom-service.entity';
import { CustomServiceCategory } from './entities/custom-service-category.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

// RN-QA-010: isolamento multi-tenant em Serviços Personalizados — achado real de
// auditoria (controller inteiro sem @Roles nem checagem de tenant).

const franquiaA = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const franquiaB = { sub: 'u2', role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const matriz = { sub: 'u3', role: Role.MASTER_ADMIN, tenantId: null };

const mockRepo = { findOne: jest.fn(), save: jest.fn(), create: jest.fn((x: any) => x), update: jest.fn(), delete: jest.fn() };
const mockCategoryRepo = { findOne: jest.fn(), save: jest.fn(), create: jest.fn((x: any) => x), update: jest.fn(), delete: jest.fn() };
const mockAudit = { log: jest.fn() };

describe('CustomServicesService — isolamento multi-tenant (RN-QA-010)', () => {
  let service: CustomServicesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CustomServicesService,
        { provide: getRepositoryToken(CustomService), useValue: mockRepo },
        { provide: getRepositoryToken(CustomServiceCategory), useValue: mockCategoryRepo },
        { provide: AuditLogsService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<CustomServicesService>(CustomServicesService);
    jest.clearAllMocks();
    mockRepo.update.mockResolvedValue({ affected: 1 });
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
});
