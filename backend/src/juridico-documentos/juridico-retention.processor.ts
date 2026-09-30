import { ContextoDeRede } from '../common/rls/rls-context';
import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { JURIDICO_RETENTION_QUEUE } from '../queue/queue.module';
import { JuridicoRetentionSchedulerService } from './juridico-retention.scheduler';

@Processor(JURIDICO_RETENTION_QUEUE)
export class JuridicoRetentionProcessor extends WorkerHost {
  private readonly logger = new Logger(JuridicoRetentionProcessor.name);

  constructor(private readonly schedulerService: JuridicoRetentionSchedulerService) {
    super();
  }

  // RLS Fase C: job de rede — varre/consolida várias franquias (bypass declarado).
  @ContextoDeRede(`job:${JURIDICO_RETENTION_QUEUE}`)
  async process(job: Job): Promise<void> {
    if (job.name !== 'run-daily') return;
    this.logger.log(`Processando job de retenção Jurídico & Contratos (jobId=${job.id})`);
    await this.schedulerService.runRetention();
  }
}
