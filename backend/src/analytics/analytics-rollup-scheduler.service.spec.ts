import { Test } from '@nestjs/testing';
import { AnalyticsRollupSchedulerService } from './analytics-rollup-scheduler.service';
import { AnalyticsRollupService } from './analytics-rollup.service';
import { AnalyticsLiveSnapshotService } from './analytics-live-snapshot.service';
import { AnalyticsCacheService } from './analytics-cache.service';
import { ControladoriaSnapshotService } from '../controladoria/controladoria-snapshot.service';
import { ReadReplicaService } from '../common/database/read-replica.service';
import { MetricsService } from '../observability/metrics.service';
import { getQueueToken } from '@nestjs/bullmq';
import { ANALYTICS_ROLLUP_QUEUE } from '../queue/queue.module';

jest.mock('../common/observability/sentry', () => ({ captureException: jest.fn() }));
import { captureException } from '../common/observability/sentry';

describe('AnalyticsRollupSchedulerService', () => {
  const rollup = { recomputarRecentes: jest.fn(), reconciliar: jest.fn(), backfill: jest.fn(), consolidar: jest.fn().mockResolvedValue({ linhas: 0, ms: 1 }) };
  const queue = { add: jest.fn(), getJob: jest.fn() };
  const liveSnapshot = { refresh: jest.fn().mockResolvedValue({ tenants: 0, ms: 1 }), status: jest.fn().mockResolvedValue({ segsDesdeUpdate: 5 }) };
  const ctbSnapshot = { materializarCorrente: jest.fn().mockResolvedValue({ escopos: 0, ms: 1 }), sincronizarFechados: jest.fn().mockResolvedValue(0) };
  const cache = { bumpVersion: jest.fn() };
  const replica = { enabled: false, replicaLagSeconds: jest.fn().mockResolvedValue(null) };
  const metrics = { recordAnalyticsHealth: jest.fn(), recordAnalyticsSnapshotRefresh: jest.fn(), recordAnalyticsCacheOp: jest.fn() };
  let svc: AnalyticsRollupSchedulerService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const mod = await Test.createTestingModule({
      providers: [
        AnalyticsRollupSchedulerService,
        { provide: AnalyticsRollupService, useValue: rollup },
        { provide: getQueueToken(ANALYTICS_ROLLUP_QUEUE), useValue: queue },
        { provide: AnalyticsLiveSnapshotService, useValue: liveSnapshot },
        { provide: ControladoriaSnapshotService, useValue: ctbSnapshot },
        { provide: AnalyticsCacheService, useValue: cache },
        { provide: ReadReplicaService, useValue: replica },
        { provide: MetricsService, useValue: metrics },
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

  // Gate 11.5 (FASE 5) — backfill assíncrono
  it('enfileirarBackfill: sem job prévio → add("backfill") + jobId fixo (dedup)', async () => {
    queue.getJob.mockResolvedValue(null);
    const r = await svc.enfileirarBackfill({});
    expect(r).toEqual({ enfileirado: true, jobId: AnalyticsRollupSchedulerService.BACKFILL_JOB_ID });
    expect(queue.add).toHaveBeenCalledWith('backfill', { desde: undefined, ate: undefined }, expect.objectContaining({ jobId: AnalyticsRollupSchedulerService.BACKFILL_JOB_ID }));
  });

  it('enfileirarBackfill: já há um backfill ativo → não enfileira outro', async () => {
    queue.getJob.mockResolvedValue({ getState: jest.fn().mockResolvedValue('active') });
    const r = await svc.enfileirarBackfill({});
    expect(r.enfileirado).toBe(false);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('runBackfill: roda o backfill e reconcilia; divergência → Sentry', async () => {
    rollup.backfill.mockResolvedValue({ dias: 3, primeiro: '2026-01-01', ultimo: '2026-01-03' });
    rollup.reconciliar.mockResolvedValue({ ok: false, divergencias: [{ campo: 'corridas_total', rollup: 1, origem: 2, delta: -1 }] });
    await svc.runBackfill({});
    expect(rollup.backfill).toHaveBeenCalled();
    expect(captureException).toHaveBeenCalledWith(expect.any(Error));
  });
});
