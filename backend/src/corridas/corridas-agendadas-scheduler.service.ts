import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { CorridasAgendadasService } from './corridas-agendadas.service';

// Mesmo padrão de RoyaltiesSchedulerService/NotificationCampaignsSchedulerService
// (setInterval via ciclo de vida do módulo, sem @nestjs/schedule) — verificação
// a cada minuto, já que um agendamento precisa disparar perto do horário exato.
@Injectable()
export class CorridasAgendadasSchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CorridasAgendadasSchedulerService.name);
  private intervalHandle: ReturnType<typeof setInterval> | null = null;
  private rodando = false;

  constructor(private readonly svc: CorridasAgendadasService) {}

  onModuleInit() {
    this.intervalHandle = setInterval(() => void this.checkAndRun(), 60 * 1000);
    this.logger.log('Scheduler de corridas agendadas iniciado (verificação a cada minuto)');
  }

  onModuleDestroy() {
    if (this.intervalHandle) clearInterval(this.intervalHandle);
  }

  private async checkAndRun() {
    if (this.rodando) return;
    this.rodando = true;
    try {
      const vencidos = await this.svc.findVencidos();
      for (const agendada of vencidos) {
        try {
          await this.svc.dispatch(agendada);
          this.logger.log(`Corrida agendada ${agendada.id} disparada`);
        } catch (err) {
          this.logger.error(`Erro ao disparar agendamento ${agendada.id}: ${(err as Error).message}`);
        }
      }
    } finally {
      this.rodando = false;
    }
  }
}
