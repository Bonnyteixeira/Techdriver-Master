import { Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Payment, PaymentStatus } from '../payments/entities/payment.entity';
import { Setting } from '../settings/entities/setting.entity';
import { PaymentProviderRegistry } from '../payment-providers/payment-provider.registry';
import { PaymentRouterService } from '../payment-providers/payment-router.service';
import { PaymentsService } from '../payments/payments.service';
import { WalletsService } from '../wallets/wallets.service';
import { CorridasService } from '../corridas/corridas.service';
import { SaqueAutomaticoService } from '../withdrawals/saque-automatico.service';
import { AsaasAdapter } from '../payment-providers/adapters/asaas.adapter';

export const GATEWAY_LAST_WEBHOOK_KEY = 'GATEWAY_LAST_WEBHOOK_ASAAS';

export interface AsaasWebhookPayload {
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

  // Certificação de produção (Financeiro — fechamento Go-Live, FASE 19,
  // achado real): tanto handleAsaas() quanto handleProvider() só checavam
  // "o status do webhook é diferente do atual?" — sem validar se a transição
  // é uma progressão pra FRENTE. Gateways reentregam webhooks fora de ordem
  // (retry de rede, fila do próprio provedor) — um evento antigo (ex.:
  // OVERDUE/PENDING) chegando DEPOIS de um evento mais recente já processado
  // (ex.: REFUNDED) regredia o pagamento de volta pra PENDENTE/APROVADO.
  // Consequência real: `iniciarDespachoSeAprovado()` disparava de novo pra
  // uma corrida já cancelada/estornada, e o pagamento aparecia como
  // "aprovado" em relatórios depois de já ter sido estornado. Estado
  // terminal (ESTORNADO/CANCELADO/RECUSADO) nunca regride; APROVADO só avança
  // pra ESTORNADO (a única transição legítima depois da aprovação).
  private static readonly TERMINAL_STATUSES = new Set<PaymentStatus>([
    PaymentStatus.ESTORNADO, PaymentStatus.CANCELADO, PaymentStatus.RECUSADO,
  ]);

  private isTransicaoValida(atual: PaymentStatus, novo: PaymentStatus): boolean {
    if (atual === novo) return false;
    if (WebhooksService.TERMINAL_STATUSES.has(atual)) return false;
    if (atual === PaymentStatus.APROVADO) return novo === PaymentStatus.ESTORNADO;
    return true;
  }

  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(Setting)
    private readonly settingsRepo: Repository<Setting>,
    private readonly providerRegistry: PaymentProviderRegistry,
    private readonly paymentRouterService: PaymentRouterService,
    private readonly paymentsService: PaymentsService,
    private readonly walletsService: WalletsService,
    private readonly corridasService: CorridasService,
    private readonly saqueAutomatico: SaqueAutomaticoService,
    private readonly asaasAdapter: AsaasAdapter,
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

    const payment = externalReference
      ? await this.paymentRepo.findOne({ where: { id: externalReference } })
      : await this.paymentRepo.findOne({ where: { asaasPaymentId: asaasId } });

    if (!payment) {
      const conciliou = await this.tentarConciliarWalletTopup(externalReference, asaasId, status);
      if (!conciliou) this.logger.warn(`Pagamento não encontrado para Asaas ID: ${asaasId}`);
      return;
    }

    const statusMap: Record<string, PaymentStatus> = {
      CONFIRMED: PaymentStatus.APROVADO,
      RECEIVED: PaymentStatus.APROVADO,
      PAYMENT_APPROVED: PaymentStatus.APROVADO,
      OVERDUE: PaymentStatus.PENDENTE,
      REFUNDED: PaymentStatus.ESTORNADO,
      REFUND_REQUESTED: PaymentStatus.ESTORNADO,
      CANCELLED: PaymentStatus.CANCELADO,
      PAYMENT_DELETED: PaymentStatus.CANCELADO,
    };

    const newStatus = statusMap[status];
    if (newStatus && this.isTransicaoValida(payment.status, newStatus)) {
      await this.paymentRepo.update(payment.id, { status: newStatus });
      this.logger.log(`Pagamento ${payment.id} → ${newStatus}`);
      // Financial Settlement Engine: webhook é o único jeito de um PIX/boleto
      // pendente virar APROVADO de forma assíncrona — sem este gatilho, o
      // pagamento fica marcado como aprovado no banco mas a carteira do
      // motorista/franquia nunca é creditada.
      if (newStatus === PaymentStatus.APROVADO) {
        await this.paymentsService.settleIfApproved(payment.id);
        // Fluxo Confirmação e Pagamento — Pix de corrida confirmado: dispara
        // o Dispatch Engine agora (a corrida ficou parada em SOLICITADA sem
        // buscar motorista até este momento, ver CorridasService.create()).
        // No-op se não for uma corrida aguardando pagamento (idempotente).
        await this.corridasService.iniciarDespachoSeAprovado(payment.rideId);
      }
      // TD-M01: estorno/chargeback vindo do gateway também precisa reverter a
      // liquidação (repasse motorista/franquia + cashback do passageiro) — antes
      // o webhook só trocava o status e o dinheiro ficava creditado.
      if (newStatus === PaymentStatus.ESTORNADO) {
        await this.paymentsService.reverterLiquidacaoPorWebhook(payment.id, 'Estorno/chargeback (webhook Asaas)')
          .catch((err) => this.logger.error(`Falha ao reverter liquidação do pagamento ${payment.id} (webhook de estorno): ${err.message}`));
      }
    } else if (newStatus && newStatus !== payment.status) {
      this.logger.warn(`Webhook Asaas fora de ordem ignorado: pagamento ${payment.id} está em ${payment.status}, evento pedia ${newStatus} — regressão de estado terminal/aprovado rejeitada.`);
    }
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

    const credentials = {
      ambiente: provider.ambiente, publicKey: provider.publicKey, secretKey: provider.secretKey,
      accessToken: provider.accessToken, webhookSecret: provider.webhookSecret,
      certificado: provider.certificado, chavePix: provider.chavePix,
    };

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
      payload = { ...payload, status: remote.status, external_reference: payload.external_reference };
    }

    const result = adapter.processWebhook(payload);
    if (!result || result.status === 'IGNORAR') return;

    const payment = result.externalReference
      ? await this.paymentRepo.findOne({ where: { id: result.externalReference } })
      : await this.paymentRepo.findOne({ where: { externalId: result.externalId } });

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

    const novoStatus = result.status as PaymentStatus;
    if (this.isTransicaoValida(payment.status, novoStatus)) {
      await this.paymentRepo.update(payment.id, { status: novoStatus });
      this.logger.log(`Pagamento ${payment.id} → ${novoStatus} (via ${provider.fornecedor})`);
      if (novoStatus === PaymentStatus.APROVADO) {
        await this.paymentsService.settleIfApproved(payment.id);
        await this.corridasService.iniciarDespachoSeAprovado(payment.rideId);
      }
      // TD-M01: estorno/chargeback do gateway reverte a liquidação da corrida.
      if (novoStatus === PaymentStatus.ESTORNADO) {
        await this.paymentsService.reverterLiquidacaoPorWebhook(payment.id, `Estorno/chargeback (webhook ${provider.fornecedor})`)
          .catch((err) => this.logger.error(`Falha ao reverter liquidação do pagamento ${payment.id} (webhook de estorno): ${err.message}`));
      }
    } else if (novoStatus !== payment.status) {
      this.logger.warn(`Webhook do gateway ${provider.fornecedor} fora de ordem ignorado: pagamento ${payment.id} está em ${payment.status}, evento pedia ${novoStatus} — regressão de estado terminal/aprovado rejeitada.`);
    }
  }
}
