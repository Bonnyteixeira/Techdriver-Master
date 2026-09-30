import { executarComoRede } from '../common/rls/rls-context';
import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { CorridasService } from './corridas.service';

// Missão Enterprise Gold (achado L — Outbox pattern, reconciliação real).
// Varre `settlement_outbox` periodicamente e reprocessa qualquer evento de
// liquidação PENDENTE (ou preso em EM_PROCESSAMENTO por um worker anterior
// que caiu) — mesmo espírito do AuditLogsSealerService (Gate Tarifas
// Dinâmicas): escritor coordenado por claim atômico no banco (aqui, `FOR
// UPDATE SKIP LOCKED` dentro de CorridasService.processarLiquidacoesPendentes,
// em vez de advisory lock — o volume de liquidações é baixo o bastante pra
// não precisar de um lock dedicado, e SKIP LOCKED já é seguro pra N réplicas).
// TICK_MS mais espaçado que o sealer de auditoria (isto é uma rede de
// segurança pro caminho já-rápido de `liquidarRepasses` no `finalizar()`,
// não o caminho principal — não precisa de latência de milissegundos).
const TICK_MS = 5000;

@Injectable()
export class SettlementOutboxWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('SettlementOutboxWorker');
  private timer?: NodeJS.Timeout;
  private rodando = false;

  constructor(private readonly corridasService: CorridasService) {}

  onModuleInit(): void {
    // RLS Fase C: worker de rede (outbox de liquidação de todas as franquias) — bypass declarado.
    this.timer = setInterval(() => void executarComoRede('worker:settlement-outbox', () => this.processar()), TICK_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async processar(): Promise<void> {
    if (this.rodando) return;
    this.rodando = true;
    try {
      const { processados, falharam } = await this.corridasService.processarLiquidacoesPendentes();
      if (processados > 0 || falharam > 0) {
        this.logger.log(`Reconciliação de liquidação: ${processados} processado(s), ${falharam} falharam/reagendados`);
      }
    } catch (e: any) {
      this.logger.error(`falha ao processar outbox de liquidação: ${e?.message}`, e?.stack);
    } finally {
      this.rodando = false;
    }
  }
}
