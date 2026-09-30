import { ContextoDeRede } from '../common/rls/rls-context';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { MARKETING_AUTO_PROMOTIONS_QUEUE } from '../queue/queue.module';

// Gate Enterprise Gold Definitivo — mesmo padrão de RoyaltiesSchedulerService:
// job repetível registrado no BullMQ (Redis coordena — múltiplas réplicas do
// backend não duplicam o scan). add() com o mesmo jobId + repeat.pattern é
// idempotente, reiniciar o backend não cria agendamentos duplicados.
// '0 3 * * *' — todo dia às 03:00 (fora do horário de pico de corridas).
@Injectable()
export class AutoPromotionsSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(AutoPromotionsSchedulerService.name);
  static readonly JOB_ID = 'marketing-auto-promotions-daily';
  static readonly CRON_DIARIO_3H = '0 3 * * *';

  constructor(@InjectQueue(MARKETING_AUTO_PROMOTIONS_QUEUE) private readonly queue: Queue) {}

  // RLS Fase C: boot de job de rede — bypass declarado.
  @ContextoDeRede('boot:auto-promotions-scheduler.service')
  async onModuleInit(): Promise<void> {
    await this.queue.add(
      'run-daily',
      {},
      { jobId: AutoPromotionsSchedulerService.JOB_ID, repeat: { pattern: AutoPromotionsSchedulerService.CRON_DIARIO_3H } },
    );
    this.logger.log('Job repetível de Promoções Automáticas registrado no BullMQ (todo dia às 03:00 — coordenado via Redis).');
  }
}
