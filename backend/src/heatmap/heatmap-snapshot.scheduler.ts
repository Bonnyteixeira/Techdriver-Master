import { ContextoDeRede } from '../common/rls/rls-context';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { HEATMAP_SNAPSHOT_QUEUE } from '../queue/queue.module';
import { HeatmapSnapshotEngine } from './heatmap-snapshot.engine';
import { HeatmapCacheService } from './heatmap-cache.service';
import { MetricsService } from '../observability/metrics.service';
import { captureException } from '../common/observability/sentry';

// Gate Mapa de Calor Enterprise — agendamento do snapshot geográfico.
// Job repetível no Redis via BullMQ (lock distribuído nativo) → com N réplicas
// do backend cada ocorrência roda UMA vez. Mesmo padrão do rollup de Analytics.
//
// 00:40 todo dia (10 min após o rollup de Analytics, para não competir por
// CPU/IO): reprocessa D-1 e D-2 (corridas finalizam/estornam com atraso),
// reconcilia D-2 (dia fechado) — divergência = ERRO + Sentry — e bumpa a
// versão do cache (histórico mudou).
@Injectable()
export class HeatmapSnapshotSchedulerService implements OnModuleInit {
  private readonly logger = new Logger('HeatmapSnapshotScheduler');
  static readonly JOB_ID = 'heatmap-snapshot-daily';
  static readonly BACKFILL_JOB_ID = 'heatmap-snapshot-backfill';
  static readonly REFRESH_HOJE_JOB_ID = 'heatmap-refresh-hoje';
  static readonly CRON_00_40 = '40 0 * * *';
  static readonly EVERY_10M = '*/10 * * * *';

  constructor(
    @InjectQueue(HEATMAP_SNAPSHOT_QUEUE) private readonly queue: Queue,
    private readonly engine: HeatmapSnapshotEngine,
    private readonly cache: HeatmapCacheService,
    private readonly metrics: MetricsService,
  ) {}

  // RLS Fase C: boot de job de rede — bypass declarado.
  @ContextoDeRede('boot:heatmap-snapshot.scheduler')
  async onModuleInit(): Promise<void> {
    await this.queue.add(
      'run-daily',
      {},
      { jobId: HeatmapSnapshotSchedulerService.JOB_ID, repeat: { pattern: HeatmapSnapshotSchedulerService.CRON_00_40 }, removeOnComplete: true, removeOnFail: 20 },
    );
    // Gate Final — refresh intradiário do dia corrente + janelas de uniques, para
    // que o endpoint NUNCA precise de um COUNT(DISTINCT) ao vivo nem para "hoje".
    await this.queue.add(
      'refresh-hoje',
      {},
      { jobId: HeatmapSnapshotSchedulerService.REFRESH_HOJE_JOB_ID, repeat: { pattern: HeatmapSnapshotSchedulerService.EVERY_10M }, removeOnComplete: true, removeOnFail: 10 },
    );
    this.logger.log('Jobs do Mapa de Calor registrados (snapshot 00:40 · refresh-hoje 10min).');
    await this.pushHealthMetrics().catch(() => undefined);
  }

  async runRefreshHoje(): Promise<void> {
    const t0 = performance.now();
    await this.engine.refreshHoje();
    this.metrics.recordHeatmapRebuild('recomputar-dia', (performance.now() - t0) / 1000);
    this.cache.bumpVersion();
    await this.pushHealthMetrics().catch(() => undefined);
  }

  async runDaily(): Promise<void> {
    const t0 = performance.now();
    await this.engine.recomputarRecentes();
    this.metrics.recordHeatmapRebuild('recomputar-recentes', (performance.now() - t0) / 1000);
    this.cache.bumpVersion();

    const d2 = new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10);
    const [rec, recU] = await Promise.all([this.engine.reconciliar(d2), this.engine.reconciliarUniques(d2)]);
    await this.pushHealthMetrics(rec.ok && recU.ok);
    if (!rec.ok || !recU.ok) {
      const msg = `RECONCILIAÇÃO DO MAPA DE CALOR FALHOU (${d2}): snapshots=${JSON.stringify(rec.divergencias)} uniques=${JSON.stringify(recU.divergencias)}`;
      this.logger.error(msg);
      captureException(new Error(msg));
      return;
    }
    this.logger.log(`Mapa de Calor recomputado e reconciliado (${d2}, 0 divergência em snapshots e uniques).`);
  }

  async enfileirarBackfill(opts: { desde?: string; ate?: string }): Promise<{ enfileirado: boolean; jobId: string }> {
    const jobId = HeatmapSnapshotSchedulerService.BACKFILL_JOB_ID;
    const existente = await this.queue.getJob(jobId);
    if (existente) {
      const estado = await existente.getState();
      if (estado === 'active' || estado === 'waiting' || estado === 'delayed') return { enfileirado: false, jobId };
      await existente.remove().catch(() => undefined);
    }
    // Gate Final — retry com backoff: um erro transitório (timeout de query
    // num tenant fora da curva, deadlock, restart do Postgres) não deve exigir
    // reenfileirar manualmente um backfill que pode levar minutos.
    await this.queue.add('backfill', { desde: opts.desde, ate: opts.ate }, {
      jobId, removeOnComplete: true, removeOnFail: 50,
      attempts: 3, backoff: { type: 'exponential', delay: 10_000 },
    });
    return { enfileirado: true, jobId };
  }

  async backfillEmAndamento(): Promise<boolean> {
    const job = await this.queue.getJob(HeatmapSnapshotSchedulerService.BACKFILL_JOB_ID);
    if (!job) return false;
    const estado = await job.getState();
    return estado === 'active' || estado === 'waiting' || estado === 'delayed';
  }

  async runBackfill(opts: { desde?: string; ate?: string }): Promise<void> {
    const t0 = performance.now();
    const r = await this.engine.backfill(opts);
    this.metrics.recordHeatmapRebuild('backfill', (performance.now() - t0) / 1000);
    this.cache.bumpVersion();
    this.logger.log(`Backfill do snapshot do Mapa de Calor concluído: ${r.dias} dias (${r.primeiro} → ${r.ultimo}).`);
    if (r.ultimo) {
      const rec = await this.engine.reconciliar(r.ultimo);
      await this.pushHealthMetrics(rec.ok);
      if (!rec.ok) {
        const msg = `RECONCILIAÇÃO PÓS-BACKFILL DO MAPA DE CALOR FALHOU: ${JSON.stringify(rec.divergencias)}`;
        this.logger.error(msg);
        captureException(new Error(msg));
      }
    }
  }

  private async pushHealthMetrics(reconciliacaoOk: boolean | null = null): Promise<void> {
    try {
      const [s, atividade] = await Promise.all([this.engine.status(), this.engine.atividadeHoje()]);
      this.metrics.recordHeatmapSnapshotHealth({
        total: s.linhas, celulas: s.celulas, totais: s.totais,
        reconciliacaoOk: reconciliacaoOk ?? s.ultimaReconciliacaoOk,
      });
      this.metrics.recordHeatmapActivity(atividade);
    } catch { /* observabilidade nunca derruba o job */ }
  }
}
