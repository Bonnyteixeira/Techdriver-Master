import { ContextoDeRede } from '../common/rls/rls-context';
import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { ANALYTICS_ROLLUP_QUEUE } from '../queue/queue.module';
import { AnalyticsRollupSchedulerService } from './analytics-rollup-scheduler.service';

// Gate 11 — consome o job repetível do rollup. O BullMQ entrega a UM worker por
// ocorrência, mesmo com várias réplicas.
@Processor(ANALYTICS_ROLLUP_QUEUE)
export class AnalyticsRollupProcessor extends WorkerHost {
  private readonly logger = new Logger('AnalyticsRollupProcessor');

  constructor(private readonly scheduler: AnalyticsRollupSchedulerService) {
    super();
  }

  // RLS Fase C: job de rede — varre/consolida várias franquias (bypass declarado).
  @ContextoDeRede(`job:${ANALYTICS_ROLLUP_QUEUE}`)
  async process(job: Job): Promise<void> {
    if (job.name === 'run-daily') {
      this.logger.log(`Processando rollup diário de Analytics (jobId=${job.id})`);
      await this.scheduler.runDaily();
      return;
    }
    if (job.name === 'backfill') {
      this.logger.log(`Processando backfill de Analytics (jobId=${job.id})`);
      await this.scheduler.runBackfill(job.data ?? {});
      return;
    }
    if (job.name === 'live-snapshot') {
      await this.scheduler.runLiveSnapshot();
      return;
    }
    if (job.name === 'controladoria-snapshot') {
      await this.scheduler.runControladoriaSnapshot();
      return;
    }
  }
}
