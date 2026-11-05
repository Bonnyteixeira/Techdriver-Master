import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { PaymentRoutingRule, ContextoNegocio, MetodoPagamento } from './entities/payment-routing-rule.entity';
import { TenantPaymentProvider } from './entities/tenant-payment-provider.entity';
import { PaymentProviderRegistry } from './payment-provider.registry';
import {
  CapacidadeGateway, GatewayConfiguracaoError, IPaymentProvider, PaymentProviderCredentials,
} from './interfaces/payment-provider.interface';
import { executarComoRede } from '../common/rls/rls-context';
import { credencialDeTeste, sandboxPermitido } from './utils/gateway-http.util';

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

// CAP-13 — métodos aceitos por contexto. Corrida é pagamento imediato: só
// cartão e Pix passam por gateway (dinheiro e carteira não têm gateway);
// boleto nunca na corrida (D3) — é da mensalidade do motorista. Contexto fora
// desta tabela (SERVICO, ASSINATURA, ROYALTY, OUTROS) segue sem restrição.
export const METODOS_POR_CONTEXTO: Partial<Record<ContextoNegocio, MetodoPagamento[]>> = {
  [ContextoNegocio.CORRIDA]: [MetodoPagamento.CARTAO_CREDITO, MetodoPagamento.CARTAO_DEBITO, MetodoPagamento.PIX],
  [ContextoNegocio.MENSALIDADE]: [MetodoPagamento.BOLETO, MetodoPagamento.PIX],
  [ContextoNegocio.SAQUE]: [MetodoPagamento.TRANSFERENCIA],
};

export function metodoPermitidoNoContexto(contexto: ContextoNegocio, metodo: MetodoPagamento): boolean {
  const permitidos = METODOS_POR_CONTEXTO[contexto];
  return !permitidos || permitidos.includes(metodo);
}

export function assertMetodoPermitidoNoContexto(contexto: ContextoNegocio, metodo: MetodoPagamento): void {
  if (!metodoPermitidoNoContexto(contexto, metodo)) {
    throw new BadRequestException(
      `O método ${metodo} não é aceito no contexto ${contexto} (aceitos: ${METODOS_POR_CONTEXTO[contexto]!.join(', ')}).`,
    );
  }
}

/** MEN-02 — sem regra de roteamento, nunca cai num gateway que o tenant não escolheu. */
export class NenhumGatewayConfiguradoError extends GatewayConfiguracaoError {
  constructor(readonly contexto: ContextoNegocio, readonly metodo: MetodoPagamento, detalhe?: string) {
    super(`Nenhum gateway configurado para ${contexto}/${metodo}${detalhe ? ` — ${detalhe}` : ''}.`);
    this.name = 'NenhumGatewayConfiguradoError';
  }
}

export function credenciaisDoProvider(provider: TenantPaymentProvider): PaymentProviderCredentials {
  return {
    ambiente: provider.ambiente,
    publicKey: provider.publicKey,
    secretKey: provider.secretKey,
    accessToken: provider.accessToken,
    webhookSecret: provider.webhookSecret,
    certificado: provider.certificado,
    chavePix: provider.chavePix,
  };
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

  async resolveChain(tenantId: string | null, contexto: ContextoNegocio, metodoPagamento: MetodoPagamento): Promise<RoutingCandidate[]> {
    assertMetodoPermitidoNoContexto(contexto, metodoPagamento);
    return executarComoRede(ORIGEM_ROTEAMENTO, () => this.resolverCadeia(tenantId, contexto, metodoPagamento));
  }

  /**
   * CAP-01 / MEN-02 — cadeia que TEM de existir: sem regra (nem do tenant nem
   * da Matriz) é erro explícito "nenhum gateway configurado para
   * <contexto>/<método>"; com `capacidade`, só entram os gateways que a
   * declaram (os outros são pulados antes do envio) e, se nenhum a tiver, a
   * recusa também é explícita — nunca um Error genérico do adapter.
   */
  async resolverCadeiaObrigatoria(
    tenantId: string | null, contexto: ContextoNegocio, metodoPagamento: MetodoPagamento, capacidade?: CapacidadeGateway,
  ): Promise<RoutingCandidate[]> {
    const cadeia = await this.resolveChain(tenantId, contexto, metodoPagamento);
    if (cadeia.length === 0) throw new NenhumGatewayConfiguradoError(contexto, metodoPagamento);
    if (!capacidade) return cadeia;
    const capazes = cadeia.filter((c) => {
      const tem = c.adapter.capacidades()[capacidade];
      if (!tem) this.logger.warn(`Gateway ${c.adapter.code} (${c.tenantPaymentProvider.nome}) não tem "${capacidade}" — pulado para ${contexto}/${metodoPagamento}.`);
      return tem;
    });
    if (capazes.length === 0) {
      throw new NenhumGatewayConfiguradoError(contexto, metodoPagamento,
        `nenhum gateway da cadeia (${cadeia.map((c) => c.adapter.code).join(', ')}) oferece "${capacidade}"`);
    }
    return capazes;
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
      const credentials = credenciaisDoProvider(provider);
      // P0-02 / RN-049 — credencial de teste nunca cobra em produção (salvo
      // homologação declarada por PAGAMENTOS_PERMITIR_SANDBOX).
      if (!sandboxPermitido() && credencialDeTeste(credentials)) {
        this.logger.warn(`Gateway ${provider.fornecedor} (${provider.nome}) está em Sandbox/credencial de teste — pulado em produção.`);
        continue;
      }
      candidates.push({ tenantPaymentProvider: provider, adapter, credentials });
    }
    return candidates;
  }

  async findProviderById(id: string): Promise<TenantPaymentProvider | null> {
    // Webhook/refund/status: acha o gateway pelo id — pode ser o de rede.
    return executarComoRede(ORIGEM_ROTEAMENTO, () => this.providersRepo.findOne({ where: { id } }));
  }

  /** Gateway que processou uma operação já registrada (estorno/captura/consulta). Null = sem adapter. */
  async candidatoPorProviderId(id: string | null | undefined): Promise<RoutingCandidate | null> {
    if (!id) return null;
    const provider = await this.findProviderById(id);
    if (!provider) return null;
    const adapter = this.registry.get(provider.fornecedor);
    if (!adapter) return null;
    return { tenantPaymentProvider: provider, adapter, credentials: credenciaisDoProvider(provider) };
  }
}
