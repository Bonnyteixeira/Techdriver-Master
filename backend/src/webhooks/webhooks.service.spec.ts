import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { WebhooksService, GATEWAY_LAST_WEBHOOK_KEY } from './webhooks.service';
import { Payment, PaymentStatus, ReferenciaPagamento } from '../payments/entities/payment.entity';
import { Setting } from '../settings/entities/setting.entity';
import { WebhookEvent } from './entities/webhook-event.entity';
import { PaymentProviderRegistry } from '../payment-providers/payment-provider.registry';
import { PaymentRouterService } from '../payment-providers/payment-router.service';
import { PaymentsService } from '../payments/payments.service';
import { WalletsService } from '../wallets/wallets.service';
import { CorridasService } from '../corridas/corridas.service';
import { SaqueAutomaticoService } from '../withdrawals/saque-automatico.service';
import { AsaasAdapter } from '../payment-providers/adapters/asaas.adapter';

const insertExec = jest.fn().mockResolvedValue(undefined);
const mockWebhookEventsRepo = {
  count: jest.fn().mockResolvedValue(0),
  createQueryBuilder: jest.fn(() => ({ insert: () => ({ into: () => ({ values: (v: unknown) => ({ orIgnore: () => ({ execute: () => insertExec(v) }) }) }) }) })),
};
const getOneAnterior = jest.fn().mockResolvedValue(null);
const mockPaymentRepo = {
  findOne: jest.fn(), update: jest.fn(),
  createQueryBuilder: jest.fn(() => ({ where: () => ({ getOne: getOneAnterior }) })),
};
const mockSettingsRepo = { findOne: jest.fn(), update: jest.fn(), create: jest.fn(), save: jest.fn() };
const mockProviderRegistry = { get: jest.fn(), isImplementado: jest.fn() };
const mockPaymentRouterService = { resolveChain: jest.fn(), findProviderById: jest.fn() };
const efeito = (status: PaymentStatus) => ({
  paymentId: 'pay-1', referenciaTipo: ReferenciaPagamento.CORRIDA, referenciaId: null, rideId: 'corrida-1',
  tenantId: 'tenant-A', passengerId: 'pas-1', driverId: null, status, anterior: PaymentStatus.PENDENTE, valor: 30,
});
const mockPaymentsService = {
  aplicarSituacaoGateway: jest.fn(),
  conciliarPorConsulta: jest.fn(),
  devolverPagamentoIndevido: jest.fn().mockResolvedValue(undefined),
};
const mockWalletsService = {
  findTopupByExternalReference: jest.fn().mockResolvedValue(null),
  findTopupByExternalId: jest.fn().mockResolvedValue(null),
  confirmarRecargaPix: jest.fn(),
};
const mockCorridasService = { aplicarEfeitosPagamento: jest.fn().mockResolvedValue(undefined) };
const mockSaqueAutomatico = { processarWebhook: jest.fn().mockResolvedValue(true) };
// Adapter real só para o parse do webhook de transferência (TRANSFER_*).
const asaasParaWebhook = Object.create(AsaasAdapter.prototype) as AsaasAdapter;

const assinado = { webhookAssinado: true };
const naoAssinado = { webhookAssinado: false };

describe('WebhooksService', () => {
  let service: WebhooksService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WebhooksService,
        { provide: getRepositoryToken(Payment), useValue: mockPaymentRepo },
        { provide: getRepositoryToken(Setting), useValue: mockSettingsRepo },
        { provide: getRepositoryToken(WebhookEvent), useValue: mockWebhookEventsRepo },
        { provide: PaymentProviderRegistry, useValue: mockProviderRegistry },
        { provide: PaymentRouterService, useValue: mockPaymentRouterService },
        { provide: PaymentsService, useValue: mockPaymentsService },
        { provide: WalletsService, useValue: mockWalletsService },
        { provide: CorridasService, useValue: mockCorridasService },
        { provide: SaqueAutomaticoService, useValue: mockSaqueAutomatico },
        { provide: AsaasAdapter, useValue: asaasParaWebhook },
      ],
    }).compile();

    service = module.get(WebhooksService);
    jest.clearAllMocks();
    mockWebhookEventsRepo.count.mockResolvedValue(0);
    getOneAnterior.mockResolvedValue(null);
  });

  describe('saque automático — webhooks de transferência', () => {
    it('Asaas TRANSFER_DONE vai para o saque automático (não para pagamentos), restrito a gateways Asaas', async () => {
      await service.handleAsaas({ event: 'TRANSFER_DONE', transfer: { id: 'tr_1', status: 'DONE', externalReference: 'saque-1' } } as any);
      expect(mockSaqueAutomatico.processarWebhook).toHaveBeenCalledWith(null, 'ASAAS', expect.objectContaining({ externalId: 'tr_1', status: 'CONCLUIDA', externalReference: 'saque-1' }));
      expect(mockPaymentRepo.findOne).not.toHaveBeenCalled();
    });

    it('webhook por gateway: transferência é aplicada com o id DESTE gateway (isolamento entre franquias)', async () => {
      const adapter = {
        validateWebhook: jest.fn().mockReturnValue(true),
        processTransferWebhook: jest.fn().mockReturnValue({ externalId: 'e1', status: 'FALHOU', gatewayStatus: 'NAO_REALIZADO' }),
        processWebhook: jest.fn(),
      };
      mockPaymentRouterService.findProviderById.mockResolvedValue({ id: 'gw-9', tenantId: 't1', fornecedor: 'EFI', webhookSecret: 's' });
      mockProviderRegistry.get.mockReturnValue(adapter);
      await service.handleProvider('gw-9', { gnExtras: { idEnvio: 'x' } }, 'assinatura');
      expect(mockSaqueAutomatico.processarWebhook).toHaveBeenCalledWith('gw-9', 'EFI', expect.objectContaining({ externalId: 'e1' }));
      expect(adapter.processWebhook).not.toHaveBeenCalled();
    });

    it('webhook de transferência com assinatura inválida nunca chega ao saque', async () => {
      const adapter = { validateWebhook: jest.fn().mockReturnValue(false), processTransferWebhook: jest.fn() };
      mockPaymentRouterService.findProviderById.mockResolvedValue({ id: 'gw-9', tenantId: 't1', fornecedor: 'EFI' });
      mockProviderRegistry.get.mockReturnValue(adapter);
      await expect(service.handleProvider('gw-9', {}, 'falsa')).rejects.toThrow('Assinatura');
      expect(mockSaqueAutomatico.processarWebhook).not.toHaveBeenCalled();
    });
  });

  describe('handleAsaas (token estático) — CAP-12: status só por consulta ao gateway', () => {
    beforeEach(() => mockSettingsRepo.findOne.mockResolvedValue(null));

    it('nunca aplica o status do payload direto: confere no gateway e aplica o efeito da consulta', async () => {
      mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', status: PaymentStatus.PENDENTE, tenantPaymentProviderId: 'tpp-1' });
      mockPaymentsService.conciliarPorConsulta.mockResolvedValue(efeito(PaymentStatus.APROVADO));

      await service.handleAsaas({ id: 'evt_1', event: 'PAYMENT_CONFIRMED', payment: { id: 'asaas-1', status: 'CONFIRMED', value: 100, netValue: 95, externalReference: 'pay-1' } });

      expect(mockPaymentRepo.update).not.toHaveBeenCalled();
      expect(mockPaymentsService.conciliarPorConsulta).toHaveBeenCalledWith(expect.objectContaining({ id: 'pay-1' }), expect.any(String));
      expect(mockCorridasService.aplicarEfeitosPagamento).toHaveBeenCalledWith([expect.objectContaining({ status: PaymentStatus.APROVADO })]);
      expect(insertExec).toHaveBeenCalledWith(expect.objectContaining({ provider: 'ASAAS', eventId: 'evt_1' }));
    });

    it('payload forjado "CONFIRMED" que o gateway não confirma não aprova nada', async () => {
      mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', status: PaymentStatus.PENDENTE });
      mockPaymentsService.conciliarPorConsulta.mockResolvedValue(null);

      await service.handleAsaas({ event: 'PAYMENT_CONFIRMED', payment: { id: 'asaas-1', status: 'CONFIRMED', value: 100, netValue: 95, externalReference: 'pay-1' } });

      expect(mockCorridasService.aplicarEfeitosPagamento).not.toHaveBeenCalled();
    });

    it('RN-051 — evento já processado é ignorado', async () => {
      mockWebhookEventsRepo.count.mockResolvedValue(1);
      await service.handleAsaas({ id: 'evt_1', event: 'PAYMENT_CONFIRMED', payment: { id: 'asaas-1', status: 'CONFIRMED', value: 100, netValue: 95, externalReference: 'pay-1' } });
      expect(mockPaymentRepo.findOne).not.toHaveBeenCalled();
      expect(mockPaymentsService.conciliarPorConsulta).not.toHaveBeenCalled();
    });

    it('não quebra quando o pagamento não é encontrado', async () => {
      mockPaymentRepo.findOne.mockResolvedValue(null);
      await expect(service.handleAsaas({ event: 'PAYMENT_CONFIRMED', payment: { id: 'asaas-x', status: 'CONFIRMED', value: 100, netValue: 95 } })).resolves.toBeUndefined();
      expect(mockPaymentsService.conciliarPorConsulta).not.toHaveBeenCalled();
    });
  });

  it('registra a data do último webhook recebido (cria a chave se não existir)', async () => {
    mockSettingsRepo.findOne.mockResolvedValue(null);
    mockSettingsRepo.create.mockImplementation((v) => v);

    await service.handleAsaas({ event: 'PAYMENT_CONFIRMED' });

    expect(mockSettingsRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: null, key: GATEWAY_LAST_WEBHOOK_KEY }));
    expect(mockSettingsRepo.save).toHaveBeenCalled();
  });

  it('atualiza a data do último webhook quando a chave já existe', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'setting-1', key: GATEWAY_LAST_WEBHOOK_KEY });

    await service.handleAsaas({ event: 'PAYMENT_CONFIRMED' });

    expect(mockSettingsRepo.update).toHaveBeenCalledWith('setting-1', expect.objectContaining({ value: expect.any(String) }));
    expect(mockSettingsRepo.save).not.toHaveBeenCalled();
  });

  describe('handleProvider (arquitetura multi-gateway)', () => {
    const provider = { id: 'tpp-1', fornecedor: 'STRIPE', nome: 'Stripe', ambiente: 'Sandbox', webhookSecret: 'segredo-123', tenantId: null as string | null };
    const mockAdapter = { validateWebhook: jest.fn(), processWebhook: jest.fn(), getStatus: jest.fn(), capacidades: jest.fn() };

    beforeEach(() => {
      mockSettingsRepo.findOne.mockResolvedValue(null);
      mockPaymentRouterService.findProviderById.mockResolvedValue(provider);
      mockProviderRegistry.get.mockReturnValue(mockAdapter);
      mockAdapter.capacidades.mockReturnValue(assinado);
      mockAdapter.validateWebhook.mockReturnValue(true);
      mockPaymentsService.aplicarSituacaoGateway.mockResolvedValue(efeito(PaymentStatus.APROVADO));
    });

    it('lança UnauthorizedException quando a assinatura é inválida', async () => {
      mockAdapter.validateWebhook.mockReturnValue(false);
      await expect(service.handleProvider('tpp-1', { payment: {} }, 'assinatura-errada')).rejects.toThrow('Assinatura de webhook inválida');
    });

    it('webhook assinado aplica a situação pelo PaymentsService (transição atômica) e o efeito na corrida', async () => {
      mockAdapter.processWebhook.mockReturnValue({ externalId: 'pi_1', externalReference: 'pay-1', status: 'APROVADO', eventId: 'evt_1' });
      mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', tenantId: 'tenant-A', status: PaymentStatus.PENDENTE, externalId: 'pi_1' });

      await service.handleProvider('tpp-1', {}, 'sig');

      expect(mockPaymentsService.aplicarSituacaoGateway).toHaveBeenCalledWith('pay-1', 'APROVADO', 'webhook STRIPE', { valorEstornado: undefined });
      expect(mockCorridasService.aplicarEfeitosPagamento).toHaveBeenCalledWith([expect.objectContaining({ rideId: 'corrida-1' })]);
      expect(mockAdapter.getStatus).not.toHaveBeenCalled();
      expect(insertExec).toHaveBeenCalledWith(expect.objectContaining({ provider: 'STRIPE', eventId: 'evt_1', resultado: 'APROVADO' }));
    });

    it('RN-051 / T-08 — webhook duplicado (mesmo evento) não reaplica efeito', async () => {
      mockAdapter.processWebhook.mockReturnValue({ externalId: 'pi_1', externalReference: 'pay-1', status: 'APROVADO', eventId: 'evt_1' });
      mockWebhookEventsRepo.count.mockResolvedValue(1);

      await service.handleProvider('tpp-1', {}, 'sig');

      expect(mockPaymentRepo.findOne).not.toHaveBeenCalled();
      expect(mockPaymentsService.aplicarSituacaoGateway).not.toHaveBeenCalled();
      expect(mockCorridasService.aplicarEfeitosPagamento).not.toHaveBeenCalled();
    });

    it('CAP-12 — adapter com webhook NÃO assinado confirma por getStatus antes de aprovar', async () => {
      mockAdapter.capacidades.mockReturnValue(naoAssinado);
      mockAdapter.processWebhook.mockReturnValue({ externalId: 'txid-1', externalReference: 'pay-1', status: 'APROVADO' });
      mockAdapter.getStatus.mockResolvedValue({ status: 'ATIVA', value: 30, situacao: 'PENDENTE' });
      mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', tenantId: 'tenant-A', status: PaymentStatus.PENDENTE, externalId: 'txid-1' });

      await service.handleProvider('tpp-1', {}, 'hmac-fixo');

      expect(mockAdapter.getStatus).toHaveBeenCalledWith(expect.anything(), 'txid-1');
      expect(mockPaymentsService.aplicarSituacaoGateway).not.toHaveBeenCalled();
    });

    it('CAP-12 — quando a consulta confirma, aplica a situação DA CONSULTA', async () => {
      mockAdapter.capacidades.mockReturnValue(naoAssinado);
      mockAdapter.processWebhook.mockReturnValue({ externalId: 'txid-1', externalReference: 'pay-1', status: 'APROVADO' });
      mockAdapter.getStatus.mockResolvedValue({ status: 'CONCLUIDA', value: 30, situacao: 'APROVADO' });
      mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', tenantId: 'tenant-A', status: PaymentStatus.PENDENTE, externalId: 'txid-1' });

      await service.handleProvider('tpp-1', {}, 'hmac-fixo');

      expect(mockPaymentsService.aplicarSituacaoGateway).toHaveBeenCalledWith('pay-1', 'APROVADO', expect.any(String), expect.anything());
    });

    it('P0-07 — Pix pago depois do cancelamento é DEVOLVIDO (não reabre a corrida)', async () => {
      mockAdapter.processWebhook.mockReturnValue({ externalId: 'pix-1', externalReference: 'pay-1', status: 'APROVADO', eventId: 'evt_9' });
      mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', tenantId: 'tenant-A', status: PaymentStatus.CANCELADO, externalId: 'pix-1' });

      await service.handleProvider('tpp-1', {}, 'sig');

      expect(mockPaymentsService.devolverPagamentoIndevido).toHaveBeenCalledWith('tpp-1', 'pix-1', 'pay-1', 'Pix pago após o cancelamento');
      expect(mockPaymentsService.aplicarSituacaoGateway).not.toHaveBeenCalled();
      expect(insertExec).toHaveBeenCalledWith(expect.objectContaining({ resultado: 'DEVOLVIDO' }));
    });

    it('P0-07 — Pix ANTERIOR (reemitido) pago quando a corrida já está quitada é devolvido', async () => {
      mockAdapter.processWebhook.mockReturnValue({ externalId: 'pix-velho', status: 'APROVADO' });
      mockPaymentRepo.findOne.mockResolvedValue(null);
      getOneAnterior.mockResolvedValue({ id: 'pay-1', tenantId: 'tenant-A', status: PaymentStatus.APROVADO, externalId: 'pix-novo', externalIdsAnteriores: ['pix-velho'] });

      await service.handleProvider('tpp-1', {}, 'sig');

      expect(mockPaymentsService.devolverPagamentoIndevido).toHaveBeenCalledWith('tpp-1', 'pix-velho', 'pay-1', 'Pix pago em duplicidade');
    });

    it('Pix ANTERIOR pago com a dívida ainda em aberto (EXPIRADO) quita a corrida', async () => {
      mockAdapter.processWebhook.mockReturnValue({ externalId: 'pix-velho', status: 'APROVADO' });
      mockPaymentRepo.findOne.mockResolvedValue(null);
      getOneAnterior.mockResolvedValue({ id: 'pay-1', tenantId: 'tenant-A', status: PaymentStatus.EXPIRADO, externalId: 'pix-novo', externalIdsAnteriores: ['pix-velho'] });

      await service.handleProvider('tpp-1', {}, 'sig');

      expect(mockPaymentsService.devolverPagamentoIndevido).not.toHaveBeenCalled();
      expect(mockPaymentsService.aplicarSituacaoGateway).toHaveBeenCalledWith('pay-1', 'APROVADO', expect.any(String), expect.anything());
    });

    it('evento IGNORAR (ex.: disputa do Stripe, CAP-08) não muda nada', async () => {
      mockAdapter.processWebhook.mockReturnValue({ externalId: 'pi_1', status: 'IGNORAR', eventId: 'evt_d' });
      await service.handleProvider('tpp-1', {}, 'sig');
      expect(mockPaymentRepo.findOne).not.toHaveBeenCalled();
      expect(mockPaymentsService.aplicarSituacaoGateway).not.toHaveBeenCalled();
    });

    it('lança NotFoundException quando o tenant_payment_provider não existe', async () => {
      mockPaymentRouterService.findProviderById.mockResolvedValue(null);
      await expect(service.handleProvider('tpp-x', {}, 'x')).rejects.toThrow('Gateway não encontrado');
    });

    // Certificação de produção (achado CRÍTICO real): assinatura válida prova
    // só que o webhook veio DE UM gateway real — nunca que o pagamento
    // referenciado pertence AO TENANT dono daquele gateway.
    describe('isolamento multi-tenant do webhook (achado crítico)', () => {
      it('rejeita quando o pagamento resolvido pertence a um tenant diferente do dono do gateway', async () => {
        mockPaymentRouterService.findProviderById.mockResolvedValue({ ...provider, tenantId: 'tenant-B' });
        mockAdapter.processWebhook.mockReturnValue({ externalId: 'pi_1', externalReference: 'pay-1', status: 'APROVADO' });
        mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', tenantId: 'tenant-A', status: PaymentStatus.PENDENTE });

        await expect(service.handleProvider('tpp-1', {}, 'sig')).rejects.toThrow('Pagamento não pertence a este gateway/tenant');
        expect(mockPaymentsService.aplicarSituacaoGateway).not.toHaveBeenCalled();
        expect(mockCorridasService.aplicarEfeitosPagamento).not.toHaveBeenCalled();
      });

      it('permite quando o pagamento pertence ao MESMO tenant do gateway', async () => {
        mockPaymentRouterService.findProviderById.mockResolvedValue({ ...provider, tenantId: 'tenant-A' });
        mockAdapter.processWebhook.mockReturnValue({ externalId: 'pi_1', externalReference: 'pay-1', status: 'APROVADO' });
        mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', tenantId: 'tenant-A', status: PaymentStatus.PENDENTE });

        await service.handleProvider('tpp-1', {}, 'sig');

        expect(mockPaymentsService.aplicarSituacaoGateway).toHaveBeenCalled();
      });

      it('recarga de carteira (WalletTopup) de outro tenant nunca é confirmada por um gateway alheio', async () => {
        mockPaymentRouterService.findProviderById.mockResolvedValue({ ...provider, tenantId: 'tenant-B' });
        mockAdapter.processWebhook.mockReturnValue({ externalId: 'asaas-1', externalReference: 'topup-de-outro-tenant', status: 'APROVADO' });
        mockPaymentRepo.findOne.mockResolvedValue(null);
        mockWalletsService.findTopupByExternalReference.mockResolvedValue({ id: 'topup-1', tenantId: 'tenant-A' });

        await service.handleProvider('tpp-1', {}, 'sig');

        expect(mockWalletsService.confirmarRecargaPix).not.toHaveBeenCalled();
      });
    });
  });
});
