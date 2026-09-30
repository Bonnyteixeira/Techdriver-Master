import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { PaymentRoutingRule, ContextoNegocio, MetodoPagamento } from './entities/payment-routing-rule.entity';
import { TenantPaymentProvider } from './entities/tenant-payment-provider.entity';
import { PaymentProviderRegistry } from './payment-provider.registry';
import { IPaymentProvider, PaymentProviderCredentials } from './interfaces/payment-provider.interface';
import { executarComoRede } from '../common/rls/rls-context';

// RLS Fase C — elevação DECLARADA: o gateway e o roteamento default da Matriz
// (tenant_id NULL, com credenciais) ficam invisíveis à franquia no banco; só
// estes dois pontos, que decidem qual conta recebe o dinheiro, os leem em
// contexto de rede. A regra de pertencimento (próprio tenant ou rede) continua
// aqui na aplicação — ver resolveChain.
const ORIGEM_ROTEAMENTO = 'pagamentos:roteamento-de-gateway';

export interface RoutingCandidate {
  tenantPaymentProvider: TenantPaymentProvider;
  adapter: IPaymentProvider;
  credentials: PaymentProviderCredentials;
}

// Payment Routing Engine oficial: Tenant → Regras (contexto de negócio +
// método de pagamento) → Payment Router → Gateway. Nunca resolve pelo método
// de pagamento sozinho (PIX de corrida e PIX de royalty podem apontar pra
// gateways diferentes) e nunca resolve tenant→gateway direto. Retorna a
// cadeia ordenada por prioridade (1→4) — quem decide tentar o próximo da
// cadeia em caso de erro é o chamador (PaymentsService/RoyaltiesScheduler),
// este serviço só resolve a ordem.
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

  resolveChain(tenantId: string | null, contexto: ContextoNegocio, metodoPagamento: MetodoPagamento): Promise<RoutingCandidate[]> {
    return executarComoRede(ORIGEM_ROTEAMENTO, () => this.resolverCadeia(tenantId, contexto, metodoPagamento));
  }

  private async resolverCadeia(tenantId: string | null, contexto: ContextoNegocio, metodoPagamento: MetodoPagamento): Promise<RoutingCandidate[]> {
    let rule = await this.rulesRepo.findOne({ where: { tenantId: tenantId ? tenantId : IsNull(), contexto, metodoPagamento, ativo: true } });
    // Sem regra própria pro tenant → cai pro roteamento default da Matriz
    // (tenant_id NULL), mesmo padrão de merge global+override de SettingsService.
    if (!rule && tenantId !== null) {
      rule = await this.rulesRepo.findOne({ where: { tenantId: IsNull(), contexto, metodoPagamento, ativo: true } });
    }
    if (!rule) return [];

    const providerIdsEmOrdem = [rule.gatewayPrioridade1, rule.gatewayPrioridade2, rule.gatewayPrioridade3, rule.gatewayPrioridade4]
      .filter((id): id is string => !!id);
    if (providerIdsEmOrdem.length === 0) return [];

    const providers = await this.providersRepo.find({ where: { id: In(providerIdsEmOrdem) } });
    const porId = new Map(providers.map((p) => [p.id, p]));

    const candidates: RoutingCandidate[] = [];
    for (const providerId of providerIdsEmOrdem) {
      const provider = porId.get(providerId);
      if (!provider || provider.status !== 'ATIVO') continue;
      // Certificação de produção (defesa em profundidade — achado crítico real):
      // upsert() já impede gravar um gatewayPrioridade de outro tenant, mas
      // resolveChain() é o ponto que de fato decide qual conta recebe o
      // dinheiro — nunca confia cegamente numa referência já persistida.
      // provider.tenantId null = gateway de rede/Matriz, compartilhado por
      // desenho; qualquer outro valor tem que bater com o tenant da regra.
      if (provider.tenantId !== null && provider.tenantId !== tenantId) {
        this.logger.warn(`Regra de roteamento (tenant ${tenantId}) aponta pro gateway ${provider.id}, que pertence a outro tenant (${provider.tenantId}) — ignorado.`);
        continue;
      }
      const adapter = this.registry.get(provider.fornecedor);
      if (!adapter) {
        this.logger.warn(`Regra de roteamento (${contexto}/${metodoPagamento}) aponta pro provedor "${provider.fornecedor}" (${provider.nome}), que ainda não tem adapter de cobrança real — pulado`);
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
          certificado: provider.certificado,
          chavePix: provider.chavePix,
        },
      });
    }
    return candidates;
  }

  async findProviderById(id: string): Promise<TenantPaymentProvider | null> {
    // Webhook/refund/status: acha o gateway pelo id — pode ser o de rede.
    return executarComoRede(ORIGEM_ROTEAMENTO, () => this.providersRepo.findOne({ where: { id } }));
  }
}
