import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { CorridasAgendadasSchedulerService } from './corridas-agendadas-scheduler.service';
import { CorridasAgendadasService } from './corridas-agendadas.service';
import { CORRIDAS_AGENDADAS_QUEUE } from '../queue/queue.module';

// P10 (hardening): antes agendado via setInterval — cada réplica do backend
// tinha seu próprio timer, então uma corrida agendada podia ser disparada
// mais de uma vez (uma por réplica). Agora o "tick" em si é um job repetível
// coordenado via Redis (BullMQ) — só uma réplica processa cada ocorrência.

const mockSvc = { findVencidos: jest.fn(), dispatch: jest.fn() };
const mockQueue = { add: jest.fn() };

describe('CorridasAgendadasSchedulerService (P10 — hardening)', () => {
  let service: CorridasAgendadasSchedulerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CorridasAgendadasSchedulerService,
        { provide: CorridasAgendadasService, useValue: mockSvc },
        { provide: getQueueToken(CORRIDAS_AGENDADAS_QUEUE), useValue: mockQueue },
      ],
    }).compile();

    service = module.get(CorridasAgendadasSchedulerService);
    jest.clearAllMocks();
  });

  it('onModuleInit registra um job repetível a cada 1 minuto, com jobId fixo (idempotente entre réplicas/restarts)', async () => {
    await service.onModuleInit();

    expect(mockQueue.add).toHaveBeenCalledWith(
      'check-due',
      {},
      { jobId: CorridasAgendadasSchedulerService.JOB_ID, repeat: { every: 60000 } },
    );
  });

  it('checkAndRun dispara todas as corridas agendadas vencidas', async () => {
    mockSvc.findVencidos.mockResolvedValue([{ id: 'a1' }, { id: 'a2' }]);
    mockSvc.dispatch.mockResolvedValue(undefined);

    await service.checkAndRun();

    expect(mockSvc.dispatch).toHaveBeenCalledTimes(2);
  });

  it('erro ao disparar um agendamento não impede o disparo dos demais', async () => {
    mockSvc.findVencidos.mockResolvedValue([{ id: 'a1' }, { id: 'a2' }]);
    mockSvc.dispatch
      .mockRejectedValueOnce(new Error('falha no disparo'))
      .mockResolvedValueOnce(undefined);

    await expect(service.checkAndRun()).resolves.toBeUndefined();
    expect(mockSvc.dispatch).toHaveBeenCalledTimes(2);
  });

  it('não faz nada quando não há agendamentos vencidos', async () => {
    mockSvc.findVencidos.mockResolvedValue([]);
    await service.checkAndRun();
    expect(mockSvc.dispatch).not.toHaveBeenCalled();
  });
});
