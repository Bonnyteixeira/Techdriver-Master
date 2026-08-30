import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DriverDisciplinaryService } from './driver-disciplinary.service';
import { DriverDisciplinaryAction, DisciplinaryActionType } from './entities/driver-disciplinary-action.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MotoristasService } from './motoristas.service';
import { Role } from '../roles/roles.enum';

// M-09: create() agora roda dentro de repo.manager.transaction — o mock
// executa o callback imediatamente com um "manager" que devolve o próprio repo.
const mockManager = { transaction: jest.fn(async (cb: any) => cb({ getRepository: () => mockRepo })) };
const mockRepo = { find: jest.fn(), create: jest.fn(), save: jest.fn(), manager: mockManager };
const mockAuditLogs = { log: jest.fn() };
const mockMotoristas = { findOne: jest.fn(), suspend: jest.fn(), block: jest.fn() };

describe('DriverDisciplinaryService', () => {
  let service: DriverDisciplinaryService;
  const requester = { role: Role.TENANT_ADMIN, tenantId: 'tenant-1', sub: 'u1' };
  const masterRequester = { role: Role.MASTER_ADMIN, tenantId: null, sub: 'master-1' };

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
    mockManager.transaction.mockImplementation(async (cb: any) => cb({ getRepository: () => mockRepo }));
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

  it('BLOQUEIO_PERMANENTE (Matriz) chama MotoristasService.block()', async () => {
    const dto = { motoristaId: 'm1', tipo: DisciplinaryActionType.BLOQUEIO_PERMANENTE, motivo: 'Fraude' } as any;
    mockRepo.create.mockReturnValue(dto);
    mockRepo.save.mockResolvedValue({ id: 'ac-3', ...dto });

    await service.create(dto, masterRequester);

    expect(mockMotoristas.block).toHaveBeenCalledWith('m1', 'Fraude', masterRequester);
  });

  // M-09: TENANT_ADMIN não bloqueia permanentemente pela porta lateral da Disciplina.
  it('M-09: BLOQUEIO_PERMANENTE por TENANT_ADMIN é 403 e não grava nada', async () => {
    const dto = { motoristaId: 'm1', tipo: DisciplinaryActionType.BLOQUEIO_PERMANENTE, motivo: 'Fraude' } as any;
    await expect(service.create(dto, requester)).rejects.toThrow();
    expect(mockRepo.save).not.toHaveBeenCalled();
    expect(mockMotoristas.block).not.toHaveBeenCalled();
  });

  // M-09: cross-tenant é barrado por findOne(id, requester) ANTES de qualquer escrita.
  it('M-09: ação disciplinar cross-tenant não grava registro órfão', async () => {
    mockMotoristas.findOne.mockRejectedValue(new Error('Acesso negado a motorista de outro tenant'));
    const dto = { motoristaId: 'm-outro', tipo: DisciplinaryActionType.ADVERTENCIA, motivo: 'x' } as any;
    await expect(service.create(dto, requester)).rejects.toThrow();
    expect(mockRepo.save).not.toHaveBeenCalled();
  });
});
