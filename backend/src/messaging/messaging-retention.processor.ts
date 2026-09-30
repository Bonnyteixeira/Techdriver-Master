import { ContextoDeRede } from '../common/rls/rls-context';
import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { MESSAGING_RETENTION_QUEUE } from '../queue/queue.module';
import { MessagingRetentionSchedulerService } from './messaging-retention.scheduler';

// Worker que de fato consome o job repetível agendado por
// MessagingRetentionSchedulerService.onModuleInit() — mesmo padrão de
// RoyaltiesProcessor: o BullMQ entrega cada ocorrência a um único worker,
// mesmo com várias réplicas do backend rodando.
@Processor(MESSAGING_RETENTION_QUEUE)
export class MessagingRetentionProcessor extends WorkerHost {
  private readonly logger = new Logger(MessagingRetentionProcessor.name);

  constructor(private readonly schedulerService: MessagingRetentionSchedulerService) {
    super();
  }

  // RLS Fase C: job de rede — varre/consolida várias franquias (bypass declarado).
  @ContextoDeRede(`job:${MESSAGING_RETENTION_QUEUE}`)
  async process(job: Job): Promise<void> {
    if (job.name !== 'run-daily') return;
    this.logger.log(`Processando job de retenção de anexos da Central de Comunicação (jobId=${job.id})`);
    await this.schedulerService.runRetention();
  }
}
