import { NotificationCampaignsProcessor } from './notification-campaigns.processor';
import { NotificationCampaignsSchedulerService } from './notification-campaigns-scheduler.service';

// P10 (hardening): worker BullMQ que de fato executa a checagem de campanhas
// vencidas — o BullMQ garante que só uma réplica processa cada ocorrência.
describe('NotificationCampaignsProcessor (P10 — hardening)', () => {
  const mockScheduler = { checkAndRun: jest.fn() } as unknown as NotificationCampaignsSchedulerService;
  let processor: NotificationCampaignsProcessor;

  beforeEach(() => {
    processor = new NotificationCampaignsProcessor(mockScheduler);
    jest.clearAllMocks();
  });

  it('chama checkAndRun() para o job "check-due"', async () => {
    await processor.process({ id: '1', name: 'check-due' } as any);
    expect(mockScheduler.checkAndRun).toHaveBeenCalledWith();
  });

  it('ignora jobs com nome diferente do esperado', async () => {
    await processor.process({ id: '2', name: 'outro-job' } as any);
    expect(mockScheduler.checkAndRun).not.toHaveBeenCalled();
  });
});
