import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PassengerDisciplinaryService } from './passenger-disciplinary.service';
import { PassengerDisciplinaryAction, PassengerDisciplinaryActionType } from './entities/passenger-disciplinary-action.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PassageirosService } from './passageiros.service';
import { Role } from '../roles/roles.enum';

const mockRepo = { find: jest.fn(), create: jest.fn(), save: jest.fn() };
const mockAuditLogs = { log: jest.fn() };
const mockPassageiros = { findOne: jest.fn(), suspend: jest.fn(), block: jest.fn() };

describe('PassengerDisciplinaryService', () => {
  let service: PassengerDisciplinaryService;
  const requester = { role: Role.TENANT_ADMIN, tenantId: 'tenant-1', sub: 'u1' };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PassengerDisciplinaryService,
        { provide: getRepositoryToken(PassengerDisciplinaryAction), useValue: mockRepo },
        { provide: AuditLogsService, useValue: mockAuditLogs },
        { provide: PassageirosService, useValue: mockPassageiros },
      ],
    }).compile();

    service = module.get(PassengerDisciplinaryService);
    jest.clearAllMocks();
    mockPassageiros.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-1', name: 'Maria' });
  });

  it('ADVERTENCIA só registra histórico — não chama suspend/block', async () => {
    const dto = { passageiroId: 'p1', tipo: PassengerDisciplinaryActionType.ADVERTENCIA, motivo: 'Atraso' } as any;
    mockRepo.create.mockReturnValue(dto);
    mockRepo.save.mockResolvedValue({ id: 'ac-1', ...dto });

    await service.create(dto, requester);

    expect(mockPassageiros.suspend).not.toHaveBeenCalled();
    expect(mockPassageiros.block).not.toHaveBeenCalled();
    expect(mockAuditLogs.log).toHaveBeenCalled();
  });

  it('SUSPENSAO também chama PassageirosService.suspend()', async () => {
    const dto = { passageiroId: 'p1', tipo: PassengerDisciplinaryActionType.SUSPENSAO, motivo: 'Reincidência' } as any;
    mockRepo.create.mockReturnValue(dto);
    mockRepo.save.mockResolvedValue({ id: 'ac-2', ...dto });

    await service.create(dto, requester);

    expect(mockPassageiros.suspend).toHaveBeenCalledWith('p1', 'Reincidência', requester);
  });

  it('BLOQUEIO_PERMANENTE também chama PassageirosService.block()', async () => {
    const dto = { passageiroId: 'p1', tipo: PassengerDisciplinaryActionType.BLOQUEIO_PERMANENTE, motivo: 'Fraude' } as any;
    mockRepo.create.mockReturnValue(dto);
    mockRepo.save.mockResolvedValue({ id: 'ac-3', ...dto });

    await service.create(dto, requester);

    expect(mockPassageiros.block).toHaveBeenCalledWith('p1', 'Fraude', requester);
  });
});
