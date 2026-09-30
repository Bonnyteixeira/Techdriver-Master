import { ContextoDeRede } from '../common/rls/rls-context';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { NotificationCampaignsService } from './notification-campaigns.service';
import { NOTIFICATION_CAMPAIGNS_QUEUE } from '../queue/queue.module';

// P10 (hardening): antes agendado via `setInterval` dentro do próprio
// processo (verificação a cada minuto) — a flag `rodando` só evitava
// sobreposição DENTRO de uma instância; com mais de uma réplica do backend,
// cada uma tinha seu próprio timer e sua própria checagem, então uma
// campanha agendada podia ser disparada 2x, 3x... (uma vez por réplica).
// Agora o "tick" em si é um job repetível no BullMQ (a cada 1 minuto,
// coordenado via Redis) — só uma réplica processa cada ocorrência.
@Injectable()
export class NotificationCampaignsSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(NotificationCampaignsSchedulerService.name);
  static readonly JOB_ID = 'notification-campaigns-tick';
  static readonly EVERY_MS = 60 * 1000;

  constructor(
    private readonly svc: NotificationCampaignsService,
    @InjectQueue(NOTIFICATION_CAMPAIGNS_QUEUE) private readonly queue: Queue,
  ) {}

  // RLS Fase C: boot de job de rede — bypass declarado.
  @ContextoDeRede('boot:notification-campaigns-scheduler.service')
  async onModuleInit(): Promise<void> {
    await this.queue.add(
      'check-due',
      {},
      { jobId: NotificationCampaignsSchedulerService.JOB_ID, repeat: { every: NotificationCampaignsSchedulerService.EVERY_MS } },
    );
    this.logger.log('Job repetível de campanhas de notificação registrado no BullMQ (a cada 1 minuto — coordenado via Redis, seguro para múltiplas réplicas).');
  }

  // Chamado pelo NotificationCampaignsProcessor a cada ocorrência do job.
  async checkAndRun(): Promise<void> {
    const vencidas = await this.svc.findAgendadasVencidas();
    for (const campanha of vencidas) {
      try {
        await this.svc.dispatchAgendada(campanha);
        this.logger.log(`Campanha agendada "${campanha.titulo}" (${campanha.id}) disparada`);
      } catch (err) {
        this.logger.error(`Erro ao disparar campanha ${campanha.id}: ${(err as Error).message}`);
      }
    }
  }
}
