import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { executarComoRede } from '../common/rls/rls-context';
import { SaqueAutomaticoService } from './saque-automatico.service';

// Conciliação dos saques automáticos em processamento — fallback do webhook do
// gateway (consulta o status da transferência pelo id). Mesmo padrão do
// SettlementOutboxWorkerService: setInterval, sem sobreposição, em contexto de
// rede (RLS). Seguro com N réplicas: toda transição é UPDATE condicional
// (… WHERE status=PROCESSANDO) — se duas réplicas consultarem o mesmo saque,
// só uma aplica o resultado. SAQUE_CONCILIACAO_DESLIGADA=true desliga (testes).
const TICK_MS = 60_000;

@Injectable()
export class SaqueConciliacaoWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('SaqueConciliacaoWorker');
  private timer?: NodeJS.Timeout;
  private rodando = false;

  constructor(private readonly saqueAutomatico: SaqueAutomaticoService) {}

  onModuleInit(): void {
    if (process.env.SAQUE_CONCILIACAO_DESLIGADA === 'true' || process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void executarComoRede('worker:saque-conciliacao', () => this.processar()), TICK_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async processar(): Promise<void> {
    if (this.rodando) return;
    this.rodando = true;
    try {
      const { consultados, resolvidos } = await this.saqueAutomatico.conciliarPendentes();
      if (consultados > 0) this.logger.log(`Conciliação de saques: ${consultados} consultado(s), ${resolvidos} resolvido(s)`);
    } catch (e: any) {
      this.logger.error(`falha na conciliação de saques: ${e?.message}`, e?.stack);
    } finally {
      this.rodando = false;
    }
  }
}
