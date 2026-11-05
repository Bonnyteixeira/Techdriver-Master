import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { executarComoRede } from '../common/rls/rls-context';
import { BillingPlansService } from '../billing-plans/billing-plans.service';
import { CobrancasMotoristaService } from './cobrancas-motorista.service';

// MEN-08 — rede de segurança da mensalidade, mesmo padrão do
// PagamentosWorkerService (setInterval + claim no banco):
//  • parcela vencida → ATRASADA; atraso além da tolerância → assinatura
//    INADIMPLENTE (RN-080);
//  • gera a cobrança (boleto/Pix pelo roteador) das parcelas que ainda não
//    têm — inclusive depois de a franquia configurar a regra MENSALIDADE.
const TICK_MS = 60_000;

@Injectable()
export class CobrancasMotoristaWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('CobrancasMotoristaWorker');
  private timer?: NodeJS.Timeout;
  private rodando = false;

  constructor(
    private readonly billingPlans: BillingPlansService,
    private readonly cobrancas: CobrancasMotoristaService,
  ) {}

  onModuleInit(): void {
    // RLS Fase C: worker de rede (mensalidades de todas as franquias) — bypass declarado.
    this.timer = setInterval(() => void executarComoRede('worker:cobrancas-motorista', () => this.processar()), TICK_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async processar(): Promise<void> {
    if (this.rodando) return;
    this.rodando = true;
    try {
      await this.billingPlans.atualizarInadimplentes();
      const geradas = await this.cobrancas.gerarCobrancasPendentes();
      if (geradas > 0) this.logger.log(`${geradas} cobrança(s) de mensalidade gerada(s)`);
    } catch (e: any) {
      this.logger.error(`falha ao processar cobranças do motorista: ${e?.message}`, e?.stack);
    } finally {
      this.rodando = false;
    }
  }
}
