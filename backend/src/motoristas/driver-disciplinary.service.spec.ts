import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DriverDisciplinaryService } from './driver-disciplinary.service';
import { DriverDisciplinaryAction, DisciplinaryActionType } from './entities/driver-disciplinary-action.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MotoristasService } from './motoristas.service';
import { Role } from '../roles/roles.enum';

const mockRepo = { find: jest.fn(), create: jest.fn(), save: jest.fn() };
const mockAuditLogs = { log: jest.fn() };
const mockMotoristas = { findOne: jest.fn(), suspend: jest.fn(), block: jest.fn() };

describe('DriverDisciplinaryService', () => {
  let service: DriverDisciplinaryService;
  const requester = { role: Role.TENANT_ADMIN, tenantId: 'tenant-1', sub: 'u1' };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DriverDisciplinaryService,
        { provide: getRepositoryToken(DriverDisciplinaryAction), useValue: mockRepo },
        { provide: AuditLogsService, useValue: mockAuditLogs },
        { provide: MotoristasService, useValue: mockMotoristas },
      ],
    }).compile();

    service = module.get(DriverDisciplinaryService);
    jest.clearAllMocks();
    mockMotoristas.findOne.mockResolvedValue({ id: 'm1', tenantId: 'tenant-1', name: 'João' });
  });

  it('ADVERTENCIA só registra histórico — não chama suspend/block', async () => {
    const dto = { motoristaId: 'm1', tipo: DisciplinaryActionType.ADVERTENCIA, motivo: 'Atraso' } as any;
    mockRepo.create.mockReturnValue(dto);
    mockRepo.save.mockResolvedValue({ id: 'ac-1', ...dto });

    await service.create(dto, requester);

    expect(mockMotoristas.suspend).not.toHaveBeenCalled();
    expect(mockMotoristas.block).not.toHaveBeenCalled();
    expect(mockAuditLogs.log).toHaveBeenCalled();
  });

  it('SUSPENSAO também chama MotoristasService.suspend()', async () => {
    const dto = { motoristaId: 'm1', tipo: DisciplinaryActionType.SUSPENSAO, motivo: 'Reincidência' } as any;
    mockRepo.create.mockReturnValue(dto);
    mockRepo.save.mockResolvedValue({ id: 'ac-2', ...dto });

    await service.create(dto, requester);

    expect(mockMotoristas.suspend).toHaveBeenCalledWith('m1', 'Reincidência', requester);
  });

  it('BLOQUEIO_PERMANENTE também chama MotoristasService.block()', async () => {
    const dto = { motoristaId: 'm1', tipo: DisciplinaryActionType.BLOQUEIO_PERMANENTE, motivo: 'Fraude' } as any;
    mockRepo.create.mockReturnValue(dto);
    mockRepo.save.mockResolvedValue({ id: 'ac-3', ...dto });

    await service.create(dto, requester);

    expect(mockMotoristas.block).toHaveBeenCalledWith('m1', 'Fraude', requester);
  });
});
