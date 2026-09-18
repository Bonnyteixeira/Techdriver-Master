import { MessagingRetentionProcessor } from './messaging-retention.processor';
import { MessagingRetentionSchedulerService } from './messaging-retention.scheduler';

// Worker BullMQ que de fato executa a retenção diária — o BullMQ garante que
// só uma réplica do backend processa cada ocorrência do job.
describe('MessagingRetentionProcessor', () => {
  const mockScheduler = { runRetention: jest.fn() } as unknown as MessagingRetentionSchedulerService;
  let processor: MessagingRetentionProcessor;

  beforeEach(() => {
    processor = new MessagingRetentionProcessor(mockScheduler);
    jest.clearAllMocks();
  });

  it('chama runRetention() para o job "run-daily"', async () => {
    await processor.process({ id: '1', name: 'run-daily' } as any);
    expect(mockScheduler.runRetention).toHaveBeenCalledWith();
  });

  it('ignora jobs com nome diferente do esperado', async () => {
    await processor.process({ id: '2', name: 'outro-job' } as any);
    expect(mockScheduler.runRetention).not.toHaveBeenCalled();
  });
});
