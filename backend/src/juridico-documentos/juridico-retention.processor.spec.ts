import { JuridicoRetentionProcessor } from './juridico-retention.processor';
import { JuridicoRetentionSchedulerService } from './juridico-retention.scheduler';

// Worker BullMQ que de fato executa a retenção diária — o BullMQ garante que
// só uma réplica do backend processa cada ocorrência do job.
describe('JuridicoRetentionProcessor', () => {
  const mockScheduler = { runRetention: jest.fn() } as unknown as JuridicoRetentionSchedulerService;
  let processor: JuridicoRetentionProcessor;

  beforeEach(() => {
    processor = new JuridicoRetentionProcessor(mockScheduler);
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
