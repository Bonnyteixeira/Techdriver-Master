import { RoyaltiesProcessor } from './royalties.processor';
import { RoyaltiesSchedulerService } from './royalties-scheduler.service';

// P10 (hardening): worker BullMQ que de fato executa o cálculo mensal —
// o BullMQ garante que só uma réplica processa cada ocorrência do job.
describe('RoyaltiesProcessor (P10 — hardening)', () => {
  const mockScheduler = { runMonthlyCalculation: jest.fn() } as unknown as RoyaltiesSchedulerService;
  let processor: RoyaltiesProcessor;

  beforeEach(() => {
    processor = new RoyaltiesProcessor(mockScheduler);
    jest.clearAllMocks();
  });

  it('chama runMonthlyCalculation() para o job "run-monthly"', async () => {
    await processor.process({ id: '1', name: 'run-monthly' } as any);
    expect(mockScheduler.runMonthlyCalculation).toHaveBeenCalledWith();
  });

  it('ignora jobs com nome diferente do esperado', async () => {
    await processor.process({ id: '2', name: 'outro-job' } as any);
    expect(mockScheduler.runMonthlyCalculation).not.toHaveBeenCalled();
  });
});
