import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { PaymentRoutingRule, OperacaoFinanceira } from './entities/payment-routing-rule.entity';

export type RoteamentoFinanceiro = Record<OperacaoFinanceira, string | null>;

const OPERACOES = Object.values(OperacaoFinanceira);

@Injectable()
export class PaymentRoutingRulesService {
  constructor(
    @InjectRepository(PaymentRoutingRule)
    private readonly repo: Repository<PaymentRoutingRule>,
  ) {}

  // Formato flat (operação → providerId) igual ao RoteamentoFinanceiro que já
  // existia em `settings` — cada operação aqui é a linha de prioridade 1.
  // Failover (prioridade 2+) fica disponível via resolveChain() no
  // PaymentRouterService mesmo sem UI própria ainda.
  async get(tenantId: string | null): Promise<RoteamentoFinanceiro> {
    const rows = await this.repo.find({ where: { tenantId: tenantId ?? IsNull(), prioridade: 1 } });
    const porOperacao = new Map(rows.map((r) => [r.operacao, r.tenantPaymentProviderId]));
    return Object.fromEntries(OPERACOES.map((op) => [op, porOperacao.get(op) ?? null])) as RoteamentoFinanceiro;
  }

  async update(tenantId: string | null, patch: Partial<RoteamentoFinanceiro>): Promise<RoteamentoFinanceiro> {
    for (const [operacao, providerId] of Object.entries(patch)) {
      const existente = await this.repo.findOne({ where: { tenantId: tenantId ?? IsNull(), operacao: operacao as OperacaoFinanceira, prioridade: 1 } });
      if (!providerId) {
        if (existente) await this.repo.delete(existente.id);
        continue;
      }
      if (existente) {
        await this.repo.update(existente.id, { tenantPaymentProviderId: providerId });
      } else {
        await this.repo.save(this.repo.create({ tenantId, operacao: operacao as OperacaoFinanceira, tenantPaymentProviderId: providerId, prioridade: 1 }));
      }
    }
    return this.get(tenantId);
  }
}
