import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PassengerDisciplinaryService } from './passenger-disciplinary.service';
import { PassengerDisciplinaryAction, PassengerDisciplinaryActionType } from './entities/passenger-disciplinary-action.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PassageirosService } from './passageiros.service';
import { Role } from '../roles/roles.enum';

// P-05: create() agora roda dentro de repo.manager.transaction.
const mockManager = { transaction: jest.fn(async (cb: any) => cb({ getRepository: () => mockRepo })) };
const mockRepo = { find: jest.fn(), create: jest.fn(), save: jest.fn(), manager: mockManager };
const mockAuditLogs = { log: jest.fn() };
const mockPassageiros = { findOne: jest.fn(), suspend: jest.fn(), block: jest.fn() };

describe('PassengerDisciplinaryService', () => {
  let service: PassengerDisciplinaryService;
  const requester = { role: Role.TENANT_ADMIN, tenantId: 'tenant-1', sub: 'u1' };
  const masterRequester = { role: Role.MASTER_ADMIN, tenantId: null, sub: 'm1' };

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
    mockManager.transaction.mockImplementation(async (cb: any) => cb({ getRepository: () => mockRepo }));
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

  it('BLOQUEIO_PERMANENTE (Matriz) chama PassageirosService.block()', async () => {
    const dto = { passageiroId: 'p1', tipo: PassengerDisciplinaryActionType.BLOQUEIO_PERMANENTE, motivo: 'Fraude' } as any;
    mockRepo.create.mockReturnValue(dto);
    mockRepo.save.mockResolvedValue({ id: 'ac-3', ...dto });

    await service.create(dto, masterRequester);

    expect(mockPassageiros.block).toHaveBeenCalledWith('p1', 'Fraude', masterRequester);
  });

  // P-05: TENANT_ADMIN não bloqueia permanentemente pela porta lateral da Disciplina.
  it('P-05: BLOQUEIO_PERMANENTE por TENANT_ADMIN → 403, nada gravado', async () => {
    const dto = { passageiroId: 'p1', tipo: PassengerDisciplinaryActionType.BLOQUEIO_PERMANENTE, motivo: 'x' } as any;
    await expect(service.create(dto, requester)).rejects.toThrow();
    expect(mockRepo.save).not.toHaveBeenCalled();
    expect(mockPassageiros.block).not.toHaveBeenCalled();
  });

  // P-05: cross-tenant barrado por findOne(id, requester) ANTES de qualquer escrita.
  it('P-05: ação disciplinar cross-tenant não grava registro órfão', async () => {
    mockPassageiros.findOne.mockRejectedValue(new Error('Acesso negado a passageiro de outro tenant'));
    const dto = { passageiroId: 'p-outro', tipo: PassengerDisciplinaryActionType.ADVERTENCIA, motivo: 'x' } as any;
    await expect(service.create(dto, requester)).rejects.toThrow();
    expect(mockRepo.save).not.toHaveBeenCalled();
  });
});
