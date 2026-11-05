import { Injectable, Logger, NotFoundException, Optional, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Payment, PaymentStatus } from '../payments/entities/payment.entity';
import { Setting } from '../settings/entities/setting.entity';
import { PaymentProviderRegistry } from '../payment-providers/payment-provider.registry';
import { PaymentRouterService, credenciaisDoProvider } from '../payment-providers/payment-router.service';
import { SituacaoGateway } from '../payment-providers/interfaces/payment-provider.interface';
import { EfeitoPagamento, PaymentsService } from '../payments/payments.service';
import { WalletsService } from '../wallets/wallets.service';
import { CorridasService } from '../corridas/corridas.service';
import { CobrancasMotoristaService } from '../cobrancas-motorista/cobrancas-motorista.service';
import { SaqueAutomaticoService } from '../withdrawals/saque-automatico.service';
import { AsaasAdapter } from '../payment-providers/adapters/asaas.adapter';
import { WebhookEvent } from './entities/webhook-event.entity';

export const GATEWAY_LAST_WEBHOOK_KEY = 'GATEWAY_LAST_WEBHOOK_ASAAS';

export interface AsaasWebhookPayload {
  id?: string;
  event: string;
  transfer?: { id: string; status: string; externalReference?: string; failReason?: string; transactionReceiptUrl?: string };
  payment?: {
    id: string;
    status: string;
    value: number;
    netValue: number;
    externalReference?: string;
  };
}

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  // Transição de status (gateway reentrega fora de ordem — achado real da
  // Fase 19: estado terminal nunca regride, APROVADO só avança para estorno)
  // fica em PaymentsService.aplicarSituacaoGateway, a mesma usada pela
  // consulta ao gateway e pelo worker de pendências.

  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(Setting)
    private readonly settingsRepo: Repository<Setting>,
    @InjectRepository(WebhookEvent)
    private readonly webhookEventsRepo: Repository<WebhookEvent>,
    private readonly providerRegistry: PaymentProviderRegistry,
    private readonly paymentRouterService: PaymentRouterService,
    private readonly paymentsService: PaymentsService,
    private readonly walletsService: WalletsService,
    private readonly corridasService: CorridasService,
    private readonly saqueAutomatico: SaqueAutomaticoService,
    private readonly asaasAdapter: AsaasAdapter,
    // MEN-04 / DIA-01 — efeitos de mensalidade/diária; opcional só para os
    // testes antigos que montam o service sem ele.
    @Optional() private readonly cobrancasMotorista?: CobrancasMotoristaService,
  ) {}

  // Escrita interna do sistema (disparada pelo próprio Asaas, não por um
  // usuário) — grava direto no repositório em vez de SettingsService.upsertMany(),
  // que exige role MASTER_ADMIN/SUPER_ADMIN pra escopo global (guard certo pra
  // escrita vinda do painel, não se aplica aqui). Usado pela tela de Gateways
  // pra mostrar "última conexão" real em vez de um horário fictício.
  private async registrarUltimoWebhook(): Promise<void> {
    const existing = await this.settingsRepo.findOne({ where: { tenantId: IsNull(), key: GATEWAY_LAST_WEBHOOK_KEY } });
    const value = new Date().toISOString();
    if (existing) {
      await this.settingsRepo.update(existing.id, { value });
    } else {
      await this.settingsRepo.save(this.settingsRepo.create({ tenantId: null, key: GATEWAY_LAST_WEBHOOK_KEY, value }));
    }
  }

  // Webhook global do Asaas (token estático `ASAAS_WEBHOOK_TOKEN`). Token não
  // é assinatura sobre o corpo: o status do payload NUNCA é aplicado direto
  // (CAP-12) — o pagamento é conferido no gateway que o processou
  // (`getStatus`) e só a resposta da consulta muda o status.
  async handleAsaas(payload: AsaasWebhookPayload): Promise<void> {
    this.logger.log(`Asaas webhook recebido: ${payload.event}`);
    void this.registrarUltimoWebhook();

    // Saque automático — eventos TRANSFER_* (transferência para a conta do motorista).
    const transferencia = this.asaasAdapter.processTransferWebhook(payload);
    if (transferencia) {
      const casou = await this.saqueAutomatico.processarWebhook(null, 'ASAAS', transferencia);
      if (!casou) this.logger.warn(`Webhook de transferência Asaas ${transferencia.externalId} não corresponde a nenhum saque automático.`);
      return;
    }

    if (!payload.payment) return;

    const { id: asaasId, status, externalReference } = payload.payment;
    const eventId = typeof payload.id === 'string' ? payload.id : undefined;
    if (await this.eventoJaProcessado('ASAAS', eventId)) return;

    const payment = externalReference
      ? await this.paymentRepo.findOne({ where: { id: externalReference } })
      : await this.paymentRepo.findOne({ where: { externalId: asaasId } });

    if (!payment) {
      const conciliou = await this.tentarConciliarWalletTopup(externalReference, asaasId, status);
      if (!conciliou) this.logger.warn(`Pagamento não encontrado para Asaas ID: ${asaasId}`);
      return;
    }

    const efeito = await this.paymentsService.conciliarPorConsulta(payment, 'webhook Asaas + consulta');
    if (efeito) await this.aplicarEfeitos([efeito]);
    await this.registrarEvento('ASAAS', eventId, payment.tenantPaymentProviderId ?? null, efeito?.status ?? 'SEM_MUDANCA');
  }

  // Reconciliação de recarga de carteira do passageiro (WalletTopup) — só
  // entra aqui quando o externalReference/externalId do webhook não bate
  // com nenhum Payment (recarga de carteira nunca cria um Payment, é um
  // fluxo próprio, ver WalletsService.criarRecargaPix). Puramente aditivo:
  // não muda nada do caminho de Payment já existente acima.
  private readonly asaasStatusAprovado = new Set(['CONFIRMED', 'RECEIVED', 'PAYMENT_APPROVED']);

  private async tentarConciliarWalletTopup(externalReference: string | undefined, asaasId: string, status: string): Promise<boolean> {
    if (!this.asaasStatusAprovado.has(status)) return false;
    return this.tentarConciliarWalletTopupPorId(externalReference, asaasId);
  }

  // Certificação de produção (achado CRÍTICO real — Fase 12, dependência
  // cruzada com WalletsService): `expectedTenantId` (o tenant DONO do gateway
  // que efetivamente recebeu este webhook, resolvido por
  // tenantPaymentProviderId — nunca informado pelo payload) trava a recarga
  // reconciliada ao MESMO tenant do gateway. Sem isso, uma franquia com seu
  // próprio gateway configurado (credenciais e assinatura genuinamente suas)
  // conseguia forjar um webhook com `externalReference` apontando pra uma
  // recarga PENDENTE de OUTRO tenant e confirmá-la — creditando saldo real na
  // carteira do passageiro de outra franquia sem nenhum dinheiro de verdade
  // ter passado pelo gateway daquele tenant.
  private async tentarConciliarWalletTopupPorId(
    externalReference: string | undefined, externalId: string, expectedTenantId?: string | null,
  ): Promise<boolean> {
    const topup = externalReference
      ? await this.walletsService.findTopupByExternalReference(externalReference)
      : await this.walletsService.findTopupByExternalId(externalId);
    if (!topup) return false;
    if (expectedTenantId && topup.tenantId !== expectedTenantId) {
      this.logger.warn(`Webhook tentou confirmar recarga ${topup.id} (tenant ${topup.tenantId}) via gateway de outro tenant (${expectedTenantId}) — rejeitado.`);
      return false;
    }
    await this.walletsService.confirmarRecargaPix(topup.id);
    this.logger.log(`Recarga de carteira ${topup.id} confirmada via webhook`);
    return true;
  }

  // Arquitetura multi-gateway: URL de callback embute qual tenant_payment_provider
  // recebeu o evento (`urlCallback` gerado na tela de Gateways), então não
  // precisa adivinhar a credencial certa pra validar a assinatura — resolve
  // direto pela linha. Mercado Pago só manda {type,data.id} no corpo — busca o
  // pagamento real via GET antes de extrair status (Asaas já manda tudo no corpo).
  async handleProvider(tenantPaymentProviderId: string, rawPayload: unknown, signatureHeader: string | undefined): Promise<void> {
    void this.registrarUltimoWebhook();

    const provider = await this.paymentRouterService.findProviderById(tenantPaymentProviderId);
    if (!provider) throw new NotFoundException('Gateway não encontrado para este callback');

    const adapter = this.providerRegistry.get(provider.fornecedor);
    if (!adapter) throw new NotFoundException(`Provedor "${provider.fornecedor}" sem adapter registrado`);

    const credentials = credenciaisDoProvider(provider);

    if (!adapter.validateWebhook(credentials, signatureHeader)) {
      throw new UnauthorizedException('Assinatura de webhook inválida');
    }

    // Saque automático — webhook de transferência do gateway que a executou
    // (só atualiza saques executados por ESTE tenant_payment_provider).
    const transferencia = adapter.processTransferWebhook?.(rawPayload) ?? null;
    if (transferencia) {
      const casou = await this.saqueAutomatico.processarWebhook(provider.id, provider.fornecedor, transferencia);
      if (!casou) this.logger.warn(`Webhook de transferência ${provider.fornecedor} ${transferencia.externalId} não corresponde a saque deste gateway.`);
      return;
    }

    let payload = rawPayload as any;
    if (provider.fornecedor === 'MERCADO_PAGO' && payload?.type === 'payment' && payload?.data?.id) {
      const remote = await adapter.getStatus(credentials, String(payload.data.id));
      payload = { ...payload, status: remote.status, situacao: remote.situacao, external_reference: payload.external_reference };
    }

    const result = adapter.processWebhook(payload);
    if (!result || result.status === 'IGNORAR') return;

    // RN-051 / T-08 — reentrega do MESMO evento (retry de rede, fila do
    // gateway) não reaplica efeito. Sem id de evento, a trava é a transição
    // atômica de status em aplicarSituacaoGateway.
    if (await this.eventoJaProcessado(provider.fornecedor, result.eventId)) {
      this.logger.log(`Webhook ${provider.fornecedor} ${result.eventId} já processado — reentrega ignorada.`);
      return;
    }

    let payment = result.externalReference
      ? await this.paymentRepo.findOne({ where: { id: result.externalReference } })
      : await this.paymentRepo.findOne({ where: { externalId: result.externalId } });
    // P0-07 — Pix reemitido (CAP-11): o pagamento da cobrança ANTERIOR ainda
    // chega pelo id externo antigo.
    if (!payment && !result.externalReference) {
      payment = await this.paymentRepo.createQueryBuilder('p')
        .where('p.external_ids_anteriores @> CAST(:ids AS jsonb)', { ids: JSON.stringify([result.externalId]) })
        .getOne();
    }

    if (!payment) {
      const conciliou = result.status === 'APROVADO'
        && await this.tentarConciliarWalletTopupPorId(result.externalReference, result.externalId, provider.tenantId);
      if (!conciliou) this.logger.warn(`Pagamento não encontrado para o callback do gateway ${provider.fornecedor} (${provider.nome}) — external id ${result.externalId}`);
      return;
    }

    // Certificação de produção (achado CRÍTICO real): a assinatura só prova
    // que o webhook veio de UM gateway configurado na plataforma — nunca que
    // o pagamento referenciado no payload pertence AO TENANT DONO desse
    // gateway. Sem esta checagem, uma franquia com seu próprio gateway
    // (credenciais/assinatura genuinamente suas) forjava um webhook válido
    // apontando `externalReference` pra um Payment PENDENTE de OUTRO tenant e
    // o marcava APROVADO — creditava carteiras de outra franquia e
    // despachava a corrida de outro tenant sem pagamento real algum.
    // `provider.tenantId` null = gateway compartilhado/default da Matriz
    // (serve vários tenants por desenho — não restringe).
    if (provider.tenantId && payment.tenantId !== provider.tenantId) {
      this.logger.warn(`Webhook do gateway ${provider.fornecedor} (tenant_payment_provider ${tenantPaymentProviderId}, tenant ${provider.tenantId}) tentou atualizar pagamento ${payment.id} de outro tenant (${payment.tenantId}) — rejeitado.`);
      throw new UnauthorizedException('Pagamento não pertence a este gateway/tenant');
    }

    // CAP-12 — webhook sem assinatura sobre o corpo (Asaas: token estático;
    // Efí: hmac fixo na URL) não muda status sozinho: a situação só vale
    // depois de confirmada por consulta ao gateway.
    let situacao: SituacaoGateway = result.status;
    if (!adapter.capacidades().webhookAssinado && situacao !== 'PENDENTE') {
      const remoto = await adapter.getStatus(credentials, result.externalId);
      if (!remoto.situacao || remoto.situacao === 'PENDENTE' || remoto.situacao === 'IGNORAR') {
        this.logger.warn(`Webhook ${provider.fornecedor} pedia ${situacao} para o pagamento ${payment.id}, mas a consulta ao gateway não confirma (${remoto.status}) — ignorado.`);
        return;
      }
      situacao = remoto.situacao;
    }

    // P0-07 — dinheiro entrou sem dívida correspondente: Pix pago depois do
    // cancelamento (pagamento CANCELADO) ou cobrança anterior de uma
    // reemissão paga quando a dívida já estava quitada → devolução
    // automática no gateway que recebeu.
    const cobrancaAnterior = result.externalId !== payment.externalId && (payment.externalIdsAnteriores ?? []).includes(result.externalId);
    if (situacao === 'APROVADO' && (payment.status === PaymentStatus.CANCELADO || (cobrancaAnterior && payment.status === PaymentStatus.APROVADO))) {
      await this.paymentsService.devolverPagamentoIndevido(
        provider.id, result.externalId, payment.id,
        payment.status === PaymentStatus.CANCELADO ? 'Pix pago após o cancelamento' : 'Pix pago em duplicidade',
      );
      await this.registrarEvento(provider.fornecedor, result.eventId, provider.id, 'DEVOLVIDO');
      return;
    }

    const efeito = await this.paymentsService.aplicarSituacaoGateway(
      payment.id, situacao, `webhook ${provider.fornecedor}`, { valorEstornado: result.valorEstornado },
    );
    if (efeito) await this.aplicarEfeitos([efeito]);
    await this.registrarEvento(provider.fornecedor, result.eventId, provider.id, efeito?.status ?? 'SEM_MUDANCA');
  }

  /** Efeitos no domínio dono da referência (corrida: despacho, status, push; mensalidade/diária: baixa). */
  private async aplicarEfeitos(efeitos: EfeitoPagamento[]): Promise<void> {
    await this.corridasService.aplicarEfeitosPagamento(efeitos);
    await this.cobrancasMotorista?.aplicarEfeitos(efeitos);
  }

  private async eventoJaProcessado(provider: string, eventId: string | undefined): Promise<boolean> {
    if (!eventId) return false;
    return (await this.webhookEventsRepo.count({ where: { provider, eventId: eventId.slice(0, 200) } })) > 0;
  }

  // Gravado DEPOIS do efeito: se o processamento cair no meio, a reentrega
  // do gateway refaz (o efeito em si é idempotente pela transição atômica).
  private async registrarEvento(provider: string, eventId: string | undefined, tenantPaymentProviderId: string | null, resultado: string): Promise<void> {
    if (!eventId) return;
    await this.webhookEventsRepo.createQueryBuilder().insert().into(WebhookEvent)
      .values({ provider, eventId: eventId.slice(0, 200), tenantPaymentProviderId, resultado })
      .orIgnore()
      .execute()
      .catch((err) => this.logger.warn(`webhook_events: falha ao registrar ${provider}/${eventId}: ${(err as Error).message}`));
  }
}
