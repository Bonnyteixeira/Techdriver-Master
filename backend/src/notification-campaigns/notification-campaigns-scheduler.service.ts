import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { NotificationCampaignsService } from './notification-campaigns.service';

// Mesmo padrão de RoyaltiesSchedulerService (setInterval via ciclo de vida do
// módulo, sem dependência de @nestjs/schedule) — aqui a verificação é a cada
// minuto, já que notificações agendadas precisam disparar perto do horário
// exato escolhido pelo operador, não só "algum dia daquele mês".
@Injectable()
export class NotificationCampaignsSchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationCampaignsSchedulerService.name);
  private intervalHandle: ReturnType<typeof setInterval> | null = null;
  private rodando = false;

  constructor(private readonly svc: NotificationCampaignsService) {}

  onModuleInit() {
    this.intervalHandle = setInterval(() => void this.checkAndRun(), 60 * 1000);
    this.logger.log('Scheduler de campanhas de notificação iniciado (verificação a cada minuto)');
  }

  onModuleDestroy() {
    if (this.intervalHandle) clearInterval(this.intervalHandle);
  }

  private async checkAndRun() {
    if (this.rodando) return; // evita sobreposição se um disparo demorar mais que 1 minuto
    this.rodando = true;
    try {
      const vencidas = await this.svc.findAgendadasVencidas();
      for (const campanha of vencidas) {
        try {
          await this.svc.dispatchAgendada(campanha);
          this.logger.log(`Campanha agendada "${campanha.titulo}" (${campanha.id}) disparada`);
        } catch (err) {
          this.logger.error(`Erro ao disparar campanha ${campanha.id}: ${(err as Error).message}`);
        }
      }
    } finally {
      this.rodando = false;
    }
  }
}
