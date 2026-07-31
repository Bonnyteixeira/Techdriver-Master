import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { NotificationCampaignsSchedulerService } from './notification-campaigns-scheduler.service';
import { NotificationCampaignsService } from './notification-campaigns.service';
import { NOTIFICATION_CAMPAIGNS_QUEUE } from '../queue/queue.module';

// P10 (hardening): antes agendado via setInterval — cada réplica do backend
// tinha seu próprio timer, então uma campanha vencida podia ser disparada
// mais de uma vez (uma por réplica). Agora o "tick" em si é um job repetível
// coordenado via Redis (BullMQ) — só uma réplica processa cada ocorrência.

const mockSvc = { findAgendadasVencidas: jest.fn(), dispatchAgendada: jest.fn() };
const mockQueue = { add: jest.fn() };

describe('NotificationCampaignsSchedulerService (P10 — hardening)', () => {
  let service: NotificationCampaignsSchedulerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationCampaignsSchedulerService,
        { provide: NotificationCampaignsService, useValue: mockSvc },
        { provide: getQueueToken(NOTIFICATION_CAMPAIGNS_QUEUE), useValue: mockQueue },
      ],
    }).compile();

    service = module.get(NotificationCampaignsSchedulerService);
    jest.clearAllMocks();
  });

  it('onModuleInit registra um job repetível a cada 1 minuto, com jobId fixo (idempotente entre réplicas/restarts)', async () => {
    await service.onModuleInit();

    expect(mockQueue.add).toHaveBeenCalledWith(
      'check-due',
      {},
      { jobId: NotificationCampaignsSchedulerService.JOB_ID, repeat: { every: 60000 } },
    );
  });

  it('checkAndRun dispara todas as campanhas vencidas', async () => {
    mockSvc.findAgendadasVencidas.mockResolvedValue([{ id: 'c1', titulo: 'Campanha 1' }, { id: 'c2', titulo: 'Campanha 2' }]);
    mockSvc.dispatchAgendada.mockResolvedValue(undefined);

    await service.checkAndRun();

    expect(mockSvc.dispatchAgendada).toHaveBeenCalledTimes(2);
  });

  it('erro ao disparar uma campanha não impede o disparo das demais', async () => {
    mockSvc.findAgendadasVencidas.mockResolvedValue([{ id: 'c1', titulo: 'Com erro' }, { id: 'c2', titulo: 'Ok' }]);
    mockSvc.dispatchAgendada
      .mockRejectedValueOnce(new Error('falha no envio'))
      .mockResolvedValueOnce(undefined);

    await expect(service.checkAndRun()).resolves.toBeUndefined();
    expect(mockSvc.dispatchAgendada).toHaveBeenCalledTimes(2);
  });

  it('não faz nada quando não há campanhas vencidas', async () => {
    mockSvc.findAgendadasVencidas.mockResolvedValue([]);
    await service.checkAndRun();
    expect(mockSvc.dispatchAgendada).not.toHaveBeenCalled();
  });
});
