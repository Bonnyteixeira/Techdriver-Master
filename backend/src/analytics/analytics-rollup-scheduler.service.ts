import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ANALYTICS_ROLLUP_QUEUE } from '../queue/queue.module';
import { AnalyticsRollupService } from './analytics-rollup.service';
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
  static readonly CRON_00_30 = '30 0 * * *';

  constructor(
    @InjectQueue(ANALYTICS_ROLLUP_QUEUE) private readonly queue: Queue,
    private readonly rollup: AnalyticsRollupService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.queue.add(
      'run-daily',
      {},
      { jobId: AnalyticsRollupSchedulerService.JOB_ID, repeat: { pattern: AnalyticsRollupSchedulerService.CRON_00_30 } },
    );
    this.logger.log('Job repetível do rollup de Analytics registrado (00:30 diário, coordenado via Redis).');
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
    const rec = await this.rollup.reconciliar();
    if (!rec.ok) {
      const msg = `RECONCILIAÇÃO PÓS-BACKFILL DE ANALYTICS FALHOU: ${JSON.stringify(rec.divergencias)}`;
      this.logger.error(msg);
      captureException(new Error(msg));
    }
  }

  async runDaily(): Promise<void> {
    await this.rollup.recomputarRecentes();
    const rec = await this.rollup.reconciliar();
    if (!rec.ok) {
      const msg = `RECONCILIAÇÃO DO ROLLUP DE ANALYTICS FALHOU: ${JSON.stringify(rec.divergencias)}`;
      this.logger.error(msg);
      captureException(new Error(msg));
      return;
    }
    this.logger.log('Rollup de Analytics recomputado e reconciliado (0 divergência).');
  }
}
