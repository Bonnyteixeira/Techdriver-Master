import { BadRequestException, HttpException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ContextoNegocio, MetodoPagamento } from './entities/payment-routing-rule.entity';
import {
  AutorizacaoResult, ChargeResult, CreateChargeParams, GatewayConfiguracaoError, PagamentoIncertoError,
  PagamentoRecusadoError, permiteFailover,
} from './interfaces/payment-provider.interface';
import { PaymentRouterService, RoutingCandidate } from './payment-router.service';
import { PIX_EXPIRACAO_PADRAO_MIN } from './metodos-corrida.service';

export interface CobrancaGerada {
  result: ChargeResult;
  candidato: RoutingCandidate;
  /** Validade do Pix aplicada (minutos) — o servidor grava `pix_expira_em` com ela. */
  expiraEmMinutos?: number;
}

/**
 * Converte um erro de gateway em resposta HTTP honesta (o filtro global
 * transformaria um Error comum em 500 opaco): configuração ausente/recusada →
 * 400 com a causa ("nenhum gateway configurado para CORRIDA/PIX"); resultado
 * incerto → 503 (pode ter cobrado, vai para conciliação).
 */
export function erroDeGatewayParaHttp(err: unknown): unknown {
  if (err instanceof HttpException) return err;
  if (err instanceof GatewayConfiguracaoError || err instanceof PagamentoRecusadoError) return new BadRequestException(err.message);
  if (err instanceof PagamentoIncertoError) {
    return new ServiceUnavailableException('O gateway de pagamento não respondeu a tempo. A cobrança será conferida automaticamente.');
  }
  return err;
}

// Disparo de cobrança pelo Motor de Roteamento — um ponto só para PIX/boleto
// de qualquer contexto (corrida, mensalidade, diária) e para a pré-autorização
// do cartão, com a regra de failover da RN-047: a cadeia só avança quando é
// CERTO que nada foi cobrado (erro de configuração/capacidade antes do envio,
// `permiteFailover`); recusa do meio de pagamento ou resultado incerto
// (timeout/5xx) param a cadeia — nunca cobra duas vezes em gateways
// diferentes. Sem regra: erro explícito (MEN-02), nunca um gateway fixo.
@Injectable()
export class CobrancaGatewayService {
  private readonly logger = new Logger(CobrancaGatewayService.name);

  constructor(private readonly router: PaymentRouterService) {}

  async gerarCobranca(
    tenantId: string, contexto: ContextoNegocio, metodo: MetodoPagamento.PIX | MetodoPagamento.BOLETO, params: CreateChargeParams,
  ): Promise<CobrancaGerada> {
    const cadeia = await this.router.resolverCadeiaObrigatoria(tenantId, contexto, metodo, metodo === MetodoPagamento.PIX ? 'pix' : 'boleto');
    let ultimo: unknown = null;
    for (const candidato of cadeia) {
      const expiraEmMinutos = metodo === MetodoPagamento.PIX
        ? (params.expiraEmMinutos ?? candidato.tenantPaymentProvider.pixExpiracaoMinutos ?? PIX_EXPIRACAO_PADRAO_MIN)
        : undefined;
      try {
        const p = { ...params, ...(expiraEmMinutos ? { expiraEmMinutos } : {}) };
        const result = metodo === MetodoPagamento.PIX
          ? await candidato.adapter.createPix(candidato.credentials, p)
          : await candidato.adapter.createBoleto(candidato.credentials, p);
        return { result, candidato, expiraEmMinutos };
      } catch (err) {
        ultimo = err;
        this.logger.warn(`Gateway ${candidato.adapter.code} falhou para ${contexto}/${metodo} (tenant ${tenantId}): ${(err as Error).message}`);
        if (!permiteFailover(err)) throw err;
      }
    }
    throw ultimo ?? new GatewayConfiguracaoError(`Nenhum gateway disponível para ${contexto}/${metodo}.`);
  }

  /**
   * CAP-04 — pré-autorização com o cartão salvo. O token do cartão só vale no
   * gateway que o cadastrou: a cadeia é filtrada para ele (sem failover para
   * outro gateway, que não reconheceria o token).
   */
  async autorizarCartao(
    tenantId: string, metodo: MetodoPagamento.CARTAO_CREDITO | MetodoPagamento.CARTAO_DEBITO,
    cartao: { tenantPaymentProviderId: string | null; gatewayCustomerId: string; gatewayToken: string },
    params: { value: number; externalReference: string; description?: string; idempotencyKey?: string },
  ): Promise<{ autorizacao: AutorizacaoResult; candidato: RoutingCandidate }> {
    const cadeia = await this.router.resolverCadeiaObrigatoria(tenantId, ContextoNegocio.CORRIDA, metodo, 'preAutorizacao');
    const candidato = cadeia.find((c) => c.tenantPaymentProvider.id === cartao.tenantPaymentProviderId);
    if (!candidato || !candidato.adapter.autorizar) {
      throw new GatewayConfiguracaoError('O cartão foi cadastrado num gateway que não atende mais esta cidade. Cadastre o cartão novamente.');
    }
    const autorizacao = await candidato.adapter.autorizar(candidato.credentials, {
      clienteExternoId: cartao.gatewayCustomerId,
      tokenCartao: cartao.gatewayToken,
      ...params,
    });
    return { autorizacao, candidato };
  }

  /** Gateway que processou uma cobrança já registrada (consulta/estorno/captura). */
  async gatewayDoPagamento(tenantPaymentProviderId: string | null | undefined): Promise<RoutingCandidate> {
    const candidato = await this.router.candidatoPorProviderId(tenantPaymentProviderId);
    if (!candidato) {
      throw new GatewayConfiguracaoError('Pagamento sem gateway registrado (anterior ao Motor de Roteamento ou gateway removido) — operação manual no painel do gateway.');
    }
    return candidato;
  }
}
