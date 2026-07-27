import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { PaymentRoutingRule, OperacaoFinanceira } from './entities/payment-routing-rule.entity';
import { TenantPaymentProvider } from './entities/tenant-payment-provider.entity';
import { PaymentProviderRegistry } from './payment-provider.registry';
import { IPaymentProvider, PaymentProviderCredentials } from './interfaces/payment-provider.interface';

export interface RoutingCandidate {
  tenantPaymentProvider: TenantPaymentProvider;
  adapter: IPaymentProvider;
  credentials: PaymentProviderCredentials;
}

// Payment Router: Tenant → Regras → Payment Router → Gateway. Nunca resolve
// direto Tenant → Gateway. Retorna a cadeia ordenada por prioridade (RN de
// failover: PIX → Mercado Pago, indisponível → Asaas, indisponível → Efí) —
// quem decide tentar o próximo da cadeia em caso de erro é o chamador
// (PaymentsService), este serviço só resolve a ordem.
@Injectable()
export class PaymentRouterService {
  private readonly logger = new Logger(PaymentRouterService.name);

  constructor(
    @InjectRepository(PaymentRoutingRule)
    private readonly rulesRepo: Repository<PaymentRoutingRule>,
    @InjectRepository(TenantPaymentProvider)
    private readonly providersRepo: Repository<TenantPaymentProvider>,
    private readonly registry: PaymentProviderRegistry,
  ) {}

  async resolveChain(tenantId: string | null, operacao: OperacaoFinanceira): Promise<RoutingCandidate[]> {
    let rules = await this.rulesRepo.find({ where: { tenantId: tenantId ? tenantId : IsNull(), operacao }, order: { prioridade: 'ASC' } });
    // Sem regra própria pro tenant → cai pro roteamento default da Matriz
    // (tenant_id NULL), mesmo padrão de merge global+override de SettingsService.
    if (rules.length === 0 && tenantId !== null) {
      rules = await this.rulesRepo.find({ where: { tenantId: IsNull(), operacao }, order: { prioridade: 'ASC' } });
    }
    if (rules.length === 0) return [];

    const providerIds = rules.map((r) => r.tenantPaymentProviderId);
    const providers = await this.providersRepo.find({ where: { id: In(providerIds) } });
    const porId = new Map(providers.map((p) => [p.id, p]));

    const candidates: RoutingCandidate[] = [];
    for (const rule of rules) {
      const provider = porId.get(rule.tenantPaymentProviderId);
      if (!provider || provider.status !== 'ATIVO') continue;
      const adapter = this.registry.get(provider.fornecedor);
      if (!adapter) {
        this.logger.warn(`Regra de roteamento aponta pro provedor "${provider.fornecedor}" (${provider.nome}), que ainda não tem adapter de cobrança real — pulado`);
        continue;
      }
      candidates.push({
        tenantPaymentProvider: provider,
        adapter,
        credentials: {
          ambiente: provider.ambiente,
          publicKey: provider.publicKey,
          secretKey: provider.secretKey,
          accessToken: provider.accessToken,
          webhookSecret: provider.webhookSecret,
        },
      });
    }
    return candidates;
  }

  async findProviderById(id: string): Promise<TenantPaymentProvider | null> {
    return this.providersRepo.findOne({ where: { id } });
  }
}
