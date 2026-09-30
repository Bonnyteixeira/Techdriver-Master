import { ContextoDeRede } from '../common/rls/rls-context';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ANALYTICS_ROLLUP_QUEUE } from '../queue/queue.module';
import { AnalyticsRollupService } from './analytics-rollup.service';
import { AnalyticsLiveSnapshotService } from './analytics-live-snapshot.service';
import { ControladoriaSnapshotService } from '../controladoria/controladoria-snapshot.service';
import { AnalyticsCacheService } from './analytics-cache.service';
import { ReadReplicaService } from '../common/database/read-replica.service';
import { MetricsService } from '../observability/metrics.service';
import { captureException } from '../common/observability/sentry';

// Gate 11 — agendamento do rollup diário. Mesmo padrão de RoyaltiesScheduler:
// o job repetível vive no Redis via BullMQ (lock distribuído nativo), então
// com N réplicas do backend cada ocorrência é processada UMA vez só.
//
// 00:30 todo dia: D-1 já fechou (corridas da virada finalizaram). Reprocessa
// D-1 e D-2 (corridas finalizam / estornam com atraso) e roda a reconciliação
// forense — qualquer divergência vira ERRO no log + Sentry, nunca warning.
@Injectable()
export class AnalyticsRollupSchedulerService implements OnModuleInit {
  private readonly logger = new Logger('AnalyticsRollupScheduler');
  static readonly JOB_ID = 'analytics-rollup-daily';
  static readonly BACKFILL_JOB_ID = 'analytics-rollup-backfill';
  static readonly LIVE_SNAPSHOT_JOB_ID = 'analytics-live-snapshot';
  static readonly CTB_SNAPSHOT_JOB_ID = 'analytics-controladoria-snapshot';
  static readonly CRON_00_30 = '30 0 * * *';
  static readonly EVERY_30S = '*/30 * * * * *';
  static readonly EVERY_5M = '*/5 * * * *';

  constructor(
    @InjectQueue(ANALYTICS_ROLLUP_QUEUE) private readonly queue: Queue,
    private readonly rollup: AnalyticsRollupService,
    private readonly liveSnapshot: AnalyticsLiveSnapshotService,
    private readonly ctbSnapshot: ControladoriaSnapshotService,
    private readonly cache: AnalyticsCacheService,
    private readonly replica: ReadReplicaService,
    private readonly metrics: MetricsService,
  ) {}

  async snapshotsStatus() {
    const [live, ctb, lag] = await Promise.all([
      this.liveSnapshot.status(),
      this.ctbSnapshot.status(),
      this.replica.replicaLagSeconds(),
    ]);
    return { live, controladoria: ctb, replica: { enabled: this.replica.enabled, lagSeconds: lag, lagForcingPrimary: this.replica.lagForcingPrimary }, cache: this.cache.status() };
  }

  // RLS Fase C: boot de job de rede — bypass declarado.
  @ContextoDeRede('boot:analytics-rollup-scheduler.service')
  async onModuleInit(): Promise<void> {
    await this.queue.add(
      'run-daily',
      {},
      { jobId: AnalyticsRollupSchedulerService.JOB_ID, repeat: { pattern: AnalyticsRollupSchedulerService.CRON_00_30 } },
    );
    // Gate 12.1 — snapshots que tiram cálculo do caminho quente dos dashboards.
    await this.queue.add(
      'live-snapshot', {},
      { jobId: AnalyticsRollupSchedulerService.LIVE_SNAPSHOT_JOB_ID, repeat: { pattern: AnalyticsRollupSchedulerService.EVERY_30S }, removeOnComplete: true, removeOnFail: 20 },
    );
    await this.queue.add(
      'controladoria-snapshot', {},
      { jobId: AnalyticsRollupSchedulerService.CTB_SNAPSHOT_JOB_ID, repeat: { pattern: AnalyticsRollupSchedulerService.EVERY_5M }, removeOnComplete: true, removeOnFail: 20 },
    );
    this.logger.log('Jobs repetíveis de Analytics registrados (rollup 00:30 · live-snapshot 30s · controladoria-snapshot 5min).');
    // primeiro refresh imediato (não esperar 30s pós-deploy com dashboards frios)
    void this.runLiveSnapshot().catch((e) => this.logger.warn(`primeiro live-snapshot falhou: ${e?.message}`));
  }

  async runLiveSnapshot(): Promise<void> {
    try {
      const [live, cons] = await Promise.all([this.liveSnapshot.refresh(), this.rollup.consolidar()]);
      this.metrics.recordAnalyticsSnapshotRefresh('live', 'sucesso');
      this.metrics.recordAnalyticsSnapshotRefresh('consolidado', 'sucesso');
      if (live.ms > 3000) this.logger.warn(`live-snapshot lento: ${live.ms}ms para ${live.tenants} tenants`);
      if (cons.ms > 5000) this.logger.warn(`hist-consolidado lento: ${cons.ms}ms para ${cons.linhas} linhas`);
    } catch (e: any) {
      this.metrics.recordAnalyticsSnapshotRefresh('live', 'falha');
      this.logger.error(`live-snapshot/consolidado falhou: ${e?.message}`);
      throw e;
    } finally {
      // NÃO bumpa a versão do cache aqui: os dados "de hoje" mudam a cada 30s
      // mas o TTL de 45s já limita a defasagem, e invalidar tudo a cada 30s
      // faria toda janela de dashboard sofrer cold-miss. A versão só muda
      // quando o HISTÓRICO muda (cron diário / backfill).
      await this.pushHealthMetrics();
    }
  }

  private async pushHealthMetrics(): Promise<void> {
    try {
      const [lag, snap] = await Promise.all([this.replica.replicaLagSeconds(), this.liveSnapshot.status()]);
      this.metrics.recordAnalyticsHealth({
        replicaLagSeconds: lag ?? 0,
        snapshotAgeSeconds: snap.segsDesdeUpdate,
        reconciliacaoOk: null,
      });
    } catch { /* observabilidade nunca derruba o job */ }
  }

  async runControladoriaSnapshot(): Promise<void> {
    await this.ctbSnapshot.sincronizarFechados();
    const r = await this.ctbSnapshot.materializarCorrente();
    if (r.ms > 20000) this.logger.warn(`controladoria-snapshot lento: ${r.ms}ms para ${r.escopos} escopos`);
  }

  /**
   * Enfileira o backfill como job de background. O backfill de anos de
   * histórico em escala nacional leva minutos-a-horas — rodá-lo SÍNCRONO
   * dentro do POST estourava o headers-timeout do cliente/proxy (undici 300s).
   * `jobId` fixo = BullMQ deduplica: no máximo 1 backfill ativo/aguardando.
   */
  async enfileirarBackfill(opts: { desde?: string; ate?: string }): Promise<{ enfileirado: boolean; jobId: string }> {
    const jobId = AnalyticsRollupSchedulerService.BACKFILL_JOB_ID;
    const existente = await this.queue.getJob(jobId);
    if (existente) {
      const estado = await existente.getState();
      if (estado === 'active' || estado === 'waiting' || estado === 'delayed') {
        return { enfileirado: false, jobId };
      }
      await existente.remove().catch(() => undefined);
    }
    await this.queue.add('backfill', { desde: opts.desde, ate: opts.ate }, { jobId, removeOnComplete: true, removeOnFail: 50 });
    return { enfileirado: true, jobId };
  }

  /** true enquanto houver um job de backfill ativo/aguardando. */
  async backfillEmAndamento(): Promise<boolean> {
    const job = await this.queue.getJob(AnalyticsRollupSchedulerService.BACKFILL_JOB_ID);
    if (!job) return false;
    const estado = await job.getState();
    return estado === 'active' || estado === 'waiting' || estado === 'delayed';
  }

  async runBackfill(opts: { desde?: string; ate?: string }): Promise<void> {
    const r = await this.rollup.backfill(opts);
    this.logger.log(`Backfill de Analytics concluído: ${r.dias} dias (${r.primeiro} → ${r.ultimo}).`);
    await this.rollup.consolidar(); // o histórico mudou → reconsolida agora
    this.cache.bumpVersion();
    const rec = await this.rollup.reconciliar();
    this.metrics.recordAnalyticsHealth({ replicaLagSeconds: null, snapshotAgeSeconds: null, reconciliacaoOk: rec.ok });
    if (!rec.ok) {
      const msg = `RECONCILIAÇÃO PÓS-BACKFILL DE ANALYTICS FALHOU: ${JSON.stringify(rec.divergencias)}`;
      this.logger.error(msg);
      captureException(new Error(msg));
    }
  }

  async runDaily(): Promise<void> {
    await this.rollup.recomputarRecentes();
    await this.rollup.consolidar();
    this.cache.bumpVersion();
    const rec = await this.rollup.reconciliar();
    this.metrics.recordAnalyticsHealth({ replicaLagSeconds: null, snapshotAgeSeconds: null, reconciliacaoOk: rec.ok });
    if (!rec.ok) {
      const msg = `RECONCILIAÇÃO DO ROLLUP DE ANALYTICS FALHOU: ${JSON.stringify(rec.divergencias)}`;
      this.logger.error(msg);
      captureException(new Error(msg));
      return;
    }
    this.logger.log('Rollup de Analytics recomputado e reconciliado (0 divergência).');
  }
}
