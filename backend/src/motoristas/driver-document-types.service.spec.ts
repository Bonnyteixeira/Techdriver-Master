import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { DriverDocumentTypesService } from './driver-document-types.service';
import { DriverDocumentType } from './entities/driver-document-type.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const mockRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn() };
const mockAuditLogs = { log: jest.fn() };

describe('DriverDocumentTypesService', () => {
  let service: DriverDocumentTypesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DriverDocumentTypesService,
        { provide: getRepositoryToken(DriverDocumentType), useValue: mockRepo },
        { provide: AuditLogsService, useValue: mockAuditLogs },
      ],
    }).compile();

    service = module.get(DriverDocumentTypesService);
    jest.clearAllMocks();
  });

  it('list() filtra por tenantId quando informado', async () => {
    mockRepo.find.mockResolvedValue([]);
    await service.list('tenant-1');
    expect(mockRepo.find).toHaveBeenCalledWith({ where: { tenantId: 'tenant-1' }, order: { ordem: 'ASC' } });
  });

  it('list() sem tenantId (Matriz/rede) não filtra', async () => {
    mockRepo.find.mockResolvedValue([]);
    await service.list(null);
    expect(mockRepo.find).toHaveBeenCalledWith({ where: {}, order: { ordem: 'ASC' } });
  });

  it('findOne() lança NotFoundException quando não existe', async () => {
    mockRepo.findOne.mockResolvedValue(null);
    await expect(service.findOne('x')).rejects.toThrow(NotFoundException);
  });

  it('create() salva com tenantId e audita', async () => {
    const dto = { nome: 'CNH' } as any;
    mockRepo.create.mockReturnValue({ ...dto, tenantId: 'tenant-1' });
    mockRepo.save.mockResolvedValue({ id: 'tipo-1', ...dto, tenantId: 'tenant-1' });
    const result = await service.create('tenant-1', dto, 'user-1');
    expect(mockRepo.create).toHaveBeenCalledWith({ ...dto, tenantId: 'tenant-1' });
    expect(mockAuditLogs.log).toHaveBeenCalled();
    expect(result.id).toBe('tipo-1');
  });

  it('remove() apaga e audita', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'tipo-1', tenantId: 'tenant-1' });
    await service.remove('tipo-1', 'user-1');
    expect(mockRepo.delete).toHaveBeenCalledWith('tipo-1');
    expect(mockAuditLogs.log).toHaveBeenCalled();
  });
});
