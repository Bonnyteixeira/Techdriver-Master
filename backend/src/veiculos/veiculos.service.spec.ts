import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { VeiculosService } from './veiculos.service';
import { Veiculo } from './entities/veiculo.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { Role } from '../roles/roles.enum';

// RN-QA-011: isolamento multi-tenant em veículos (achado real de auditoria).

const tenantA = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const tenantB = { role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const master = { role: Role.MASTER_ADMIN, tenantId: undefined };

const mockRepo = { findOne: jest.fn(), update: jest.fn() };
const mockMotoristasRepo = { findOne: jest.fn() };
const mockServiceCategoryRepo = { findOne: jest.fn() };

describe('VeiculosService — isolamento multi-tenant (RN-QA-011)', () => {
  let service: VeiculosService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VeiculosService,
        { provide: getRepositoryToken(Veiculo), useValue: mockRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristasRepo },
        { provide: getRepositoryToken(ServiceCategory), useValue: mockServiceCategoryRepo },
      ],
    }).compile();

    service = module.get<VeiculosService>(VeiculosService);
    jest.clearAllMocks();
    mockRepo.update.mockResolvedValue({ affected: 1 });
  });

  it('findOne sem requester não checa tenant (uso interno)', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A' });
    await expect(service.findOne('v1')).resolves.toBeDefined();
  });

  it('findOne com requester de outro tenant lança ForbiddenException', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A' });
    await expect(service.findOne('v1', tenantB)).rejects.toThrow(ForbiddenException);
  });

  it('MASTER_ADMIN acessa qualquer tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A' });
    await expect(service.findOne('v1', master)).resolves.toBeDefined();
  });

  it('update nega edição de veículo de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A' });
    await expect(service.update('v1', {} as any, tenantB)).rejects.toThrow(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('vincularMotorista nega vínculo em veículo de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A' });
    await expect(service.vincularMotorista('v1', 'driver-1', tenantB)).rejects.toThrow(ForbiddenException);
  });

  it('lança NotFoundException quando o veículo não existe', async () => {
    mockRepo.findOne.mockResolvedValue(null);
    await expect(service.findOne('inexistente', tenantA)).rejects.toThrow(NotFoundException);
  });
});
