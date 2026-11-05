import { executarComoRede } from '../common/rls/rls-context';
import { Injectable, Logger, OnModuleInit, OnModuleDestroy, Optional } from '@nestjs/common';
import { PaymentsService } from '../payments/payments.service';
import { CorridasService } from './corridas.service';
import { CobrancasMotoristaService } from '../cobrancas-motorista/cobrancas-motorista.service';

// Etapa 2 — rede de segurança dos pagamentos da corrida, mesmo padrão do
// SettlementOutboxWorkerService (setInterval + claim atômico no banco):
//  • P0-05 / RN-052 — retry do estorno que falhou (ESTORNO_PENDENTE);
//  • RN-047 — conciliação por consulta de resultado incerto e captura pendente;
//  • P0-07 / CAP-14 — expiração do Pix pelo `pix_expira_em` do servidor
//    (confere no gateway antes de expirar);
//  • F3-13 — recusa sem nova tentativa no prazo cancela a corrida.
// Os efeitos na corrida (despacho, status, push PUSH-04) são aplicados pelo
// CorridasService — PaymentsModule não conhece Corridas.
const TICK_MS = 30_000;

@Injectable()
export class PagamentosWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('PagamentosWorker');
  private timer?: NodeJS.Timeout;
  private rodando = false;

  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly corridasService: CorridasService,
    // MEN-04 / DIA-01 — Pix/boleto do motorista vencido ou conciliado.
    @Optional() private readonly cobrancasMotorista?: CobrancasMotoristaService,
  ) {}

  onModuleInit(): void {
    // RLS Fase C: worker de rede (pagamentos de todas as franquias) — bypass declarado.
    this.timer = setInterval(() => void executarComoRede('worker:pagamentos-corrida', () => this.processar()), TICK_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async processar(): Promise<void> {
    if (this.rodando) return;
    this.rodando = true;
    try {
      const efeitos = await this.paymentsService.processarPendencias();
      if (efeitos.length > 0) {
        await this.corridasService.aplicarEfeitosPagamento(efeitos);
        await this.cobrancasMotorista?.aplicarEfeitos(efeitos);
        this.logger.log(`Pendências de pagamento: ${efeitos.length} efeito(s) aplicado(s)`);
      }
      const canceladas = await this.corridasService.cancelarRecusasExpiradas();
      if (canceladas > 0) this.logger.log(`${canceladas} corrida(s) cancelada(s) por pagamento recusado sem nova tentativa`);
    } catch (e: any) {
      this.logger.error(`falha ao processar pendências de pagamento: ${e?.message}`, e?.stack);
    } finally {
      this.rodando = false;
    }
  }
}
