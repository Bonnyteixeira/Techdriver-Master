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
