import { Test } from '@nestjs/testing';
import { AnalyticsRollupSchedulerService } from './analytics-rollup-scheduler.service';
import { AnalyticsRollupService } from './analytics-rollup.service';
import { getQueueToken } from '@nestjs/bullmq';
import { ANALYTICS_ROLLUP_QUEUE } from '../queue/queue.module';

jest.mock('../common/observability/sentry', () => ({ captureException: jest.fn() }));
import { captureException } from '../common/observability/sentry';

describe('AnalyticsRollupSchedulerService', () => {
  const rollup = { recomputarRecentes: jest.fn(), reconciliar: jest.fn() };
  const queue = { add: jest.fn() };
  let svc: AnalyticsRollupSchedulerService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const mod = await Test.createTestingModule({
      providers: [
        AnalyticsRollupSchedulerService,
        { provide: AnalyticsRollupService, useValue: rollup },
        { provide: getQueueToken(ANALYTICS_ROLLUP_QUEUE), useValue: queue },
      ],
    }).compile();
    svc = mod.get(AnalyticsRollupSchedulerService);
  });

  it('onModuleInit registra o job repetível idempotente (mesmo jobId + cron)', async () => {
    await svc.onModuleInit();
    expect(queue.add).toHaveBeenCalledWith('run-daily', {}, expect.objectContaining({
      jobId: AnalyticsRollupSchedulerService.JOB_ID,
      repeat: { pattern: AnalyticsRollupSchedulerService.CRON_00_30 },
    }));
  });

  it('runDaily: recomputa D-1/D-2 e, se reconciliar OK, não alerta', async () => {
    rollup.reconciliar.mockResolvedValue({ ok: true, divergencias: [] });
    await svc.runDaily();
    expect(rollup.recomputarRecentes).toHaveBeenCalled();
    expect(captureException).not.toHaveBeenCalled();
  });

  it('runDaily: divergência na reconciliação → ERRO + Sentry (nunca warning silencioso)', async () => {
    rollup.reconciliar.mockResolvedValue({ ok: false, divergencias: [{ campo: 'receita_bruta', rollup: 10, origem: 9, delta: 1 }] });
    await svc.runDaily();
    expect(captureException).toHaveBeenCalledWith(expect.any(Error));
  });
});
