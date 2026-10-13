import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { WebhooksService, GATEWAY_LAST_WEBHOOK_KEY } from './webhooks.service';
import { Payment, PaymentStatus } from '../payments/entities/payment.entity';
import { Setting } from '../settings/entities/setting.entity';
import { PaymentProviderRegistry } from '../payment-providers/payment-provider.registry';
import { PaymentRouterService } from '../payment-providers/payment-router.service';
import { PaymentsService } from '../payments/payments.service';
import { WalletsService } from '../wallets/wallets.service';
import { CorridasService } from '../corridas/corridas.service';
import { SaqueAutomaticoService } from '../withdrawals/saque-automatico.service';
import { AsaasAdapter } from '../payment-providers/adapters/asaas.adapter';

const mockPaymentRepo = { findOne: jest.fn(), update: jest.fn() };
const mockSettingsRepo = { findOne: jest.fn(), update: jest.fn(), create: jest.fn(), save: jest.fn() };
const mockProviderRegistry = { get: jest.fn(), isImplementado: jest.fn() };
const mockPaymentRouterService = { resolveChain: jest.fn(), findProviderById: jest.fn() };
const mockPaymentsService = { settleIfApproved: jest.fn(), reverterLiquidacaoPorWebhook: jest.fn().mockResolvedValue(undefined) };
const mockWalletsService = {
  findTopupByExternalReference: jest.fn().mockResolvedValue(null),
  findTopupByExternalId: jest.fn().mockResolvedValue(null),
  confirmarRecargaPix: jest.fn(),
};
const mockCorridasService = { iniciarDespachoSeAprovado: jest.fn() };
const mockSaqueAutomatico = { processarWebhook: jest.fn().mockResolvedValue(true) };
// Adapter real só para o parse do webhook de transferência (TRANSFER_*).
const asaasParaWebhook = Object.create(AsaasAdapter.prototype) as AsaasAdapter;

describe('WebhooksService', () => {
  let service: WebhooksService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WebhooksService,
        { provide: getRepositoryToken(Payment), useValue: mockPaymentRepo },
        { provide: getRepositoryToken(Setting), useValue: mockSettingsRepo },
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

  it('handleAsaas atualiza o status do pagamento resolvido por externalReference', async () => {
    mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', status: PaymentStatus.PROCESSANDO });
    mockSettingsRepo.findOne.mockResolvedValue(null);

    await service.handleAsaas({ event: 'PAYMENT_CONFIRMED', payment: { id: 'asaas-1', status: 'CONFIRMED', value: 100, netValue: 95, externalReference: 'pay-1' } });

    expect(mockPaymentRepo.update).toHaveBeenCalledWith('pay-1', { status: PaymentStatus.APROVADO });
  });

  it('handleAsaas aciona o Financial Settlement Engine quando o status vira APROVADO (P1 — hardening)', async () => {
    mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', status: PaymentStatus.PENDENTE });
    mockSettingsRepo.findOne.mockResolvedValue(null);

    await service.handleAsaas({ event: 'PAYMENT_CONFIRMED', payment: { id: 'asaas-1', status: 'CONFIRMED', value: 100, netValue: 95, externalReference: 'pay-1' } });

    expect(mockPaymentsService.settleIfApproved).toHaveBeenCalledWith('pay-1');
  });

  it('handleAsaas NÃO aciona a liquidação quando o novo status não é APROVADO', async () => {
    mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', status: PaymentStatus.PENDENTE });
    mockSettingsRepo.findOne.mockResolvedValue(null);

    await service.handleAsaas({ event: 'PAYMENT_CONFIRMED', payment: { id: 'asaas-1', status: 'CANCELLED', value: 100, netValue: 95, externalReference: 'pay-1' } });

    expect(mockPaymentsService.settleIfApproved).not.toHaveBeenCalled();
  });

  it('handleAsaas não quebra quando o pagamento não é encontrado', async () => {
    mockPaymentRepo.findOne.mockResolvedValue(null);
    mockSettingsRepo.findOne.mockResolvedValue(null);

    await expect(service.handleAsaas({ event: 'PAYMENT_CONFIRMED', payment: { id: 'asaas-x', status: 'CONFIRMED', value: 100, netValue: 95 } })).resolves.toBeUndefined();
    expect(mockPaymentRepo.update).not.toHaveBeenCalled();
  });

  it('registra a data do último webhook recebido (cria a chave se não existir)', async () => {
    mockPaymentRepo.findOne.mockResolvedValue(null);
    mockSettingsRepo.findOne.mockResolvedValue(null);
    mockSettingsRepo.create.mockImplementation((v) => v);

    await service.handleAsaas({ event: 'PAYMENT_CONFIRMED' });

    expect(mockSettingsRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: null, key: GATEWAY_LAST_WEBHOOK_KEY }));
    expect(mockSettingsRepo.save).toHaveBeenCalled();
  });

  it('atualiza a data do último webhook quando a chave já existe', async () => {
    mockPaymentRepo.findOne.mockResolvedValue(null);
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'setting-1', key: GATEWAY_LAST_WEBHOOK_KEY });

    await service.handleAsaas({ event: 'PAYMENT_CONFIRMED' });

    expect(mockSettingsRepo.update).toHaveBeenCalledWith('setting-1', expect.objectContaining({ value: expect.any(String) }));
    expect(mockSettingsRepo.save).not.toHaveBeenCalled();
  });

  describe('handleProvider (arquitetura multi-gateway)', () => {
    const provider = { id: 'tpp-1', fornecedor: 'ASAAS', ambiente: 'Sandbox', webhookSecret: 'segredo-123' };
    const mockAdapter = { validateWebhook: jest.fn(), processWebhook: jest.fn(), getStatus: jest.fn() };

    beforeEach(() => {
      mockSettingsRepo.findOne.mockResolvedValue(null);
      mockPaymentRouterService.findProviderById.mockResolvedValue(provider);
      mockProviderRegistry.get.mockReturnValue(mockAdapter);
    });

    it('lança UnauthorizedException quando a assinatura é inválida', async () => {
      mockAdapter.validateWebhook.mockReturnValue(false);
      await expect(service.handleProvider('tpp-1', { payment: {} }, 'assinatura-errada')).rejects.toThrow('Assinatura de webhook inválida');
    });

    it('atualiza o pagamento quando a assinatura é válida e o pagamento existe', async () => {
      mockAdapter.validateWebhook.mockReturnValue(true);
      mockAdapter.processWebhook.mockReturnValue({ externalId: 'asaas-1', externalReference: 'pay-1', status: 'APROVADO' });
      mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', status: PaymentStatus.PROCESSANDO });

      await service.handleProvider('tpp-1', { payment: { id: 'asaas-1' } }, 'segredo-123');

      expect(mockPaymentRepo.update).toHaveBeenCalledWith('pay-1', { status: 'APROVADO' });
      expect(mockPaymentsService.settleIfApproved).toHaveBeenCalledWith('pay-1');
    });

    it('lança NotFoundException quando o tenant_payment_provider não existe', async () => {
      mockPaymentRouterService.findProviderById.mockResolvedValue(null);
      await expect(service.handleProvider('tpp-x', {}, 'x')).rejects.toThrow('Gateway não encontrado');
    });

    // Certificação de produção (achado CRÍTICO real): assinatura válida prova
    // só que o webhook veio DE UM gateway real — nunca que o pagamento
    // referenciado pertence AO TENANT dono daquele gateway. Uma franquia com
    // seu próprio gateway (assinatura genuinamente sua) conseguia forjar um
    // webhook apontando pra um Payment PENDENTE de OUTRO tenant e aprová-lo.
    describe('isolamento multi-tenant do webhook (achado crítico)', () => {
      it('rejeita quando o pagamento resolvido pertence a um tenant diferente do dono do gateway', async () => {
        mockPaymentRouterService.findProviderById.mockResolvedValue({ ...provider, tenantId: 'tenant-B' });
        mockAdapter.validateWebhook.mockReturnValue(true);
        mockAdapter.processWebhook.mockReturnValue({ externalId: 'asaas-1', externalReference: 'pay-1', status: 'APROVADO' });
        mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', tenantId: 'tenant-A', status: PaymentStatus.PENDENTE });

        await expect(service.handleProvider('tpp-1', { payment: { id: 'asaas-1' } }, 'segredo-123'))
          .rejects.toThrow('Pagamento não pertence a este gateway/tenant');
        expect(mockPaymentRepo.update).not.toHaveBeenCalled();
        expect(mockPaymentsService.settleIfApproved).not.toHaveBeenCalled();
        expect(mockCorridasService.iniciarDespachoSeAprovado).not.toHaveBeenCalled();
      });

      it('permite quando o pagamento pertence ao MESMO tenant do gateway', async () => {
        mockPaymentRouterService.findProviderById.mockResolvedValue({ ...provider, tenantId: 'tenant-A' });
        mockAdapter.validateWebhook.mockReturnValue(true);
        mockAdapter.processWebhook.mockReturnValue({ externalId: 'asaas-1', externalReference: 'pay-1', status: 'APROVADO' });
        mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', tenantId: 'tenant-A', status: PaymentStatus.PENDENTE });

        await service.handleProvider('tpp-1', { payment: { id: 'asaas-1' } }, 'segredo-123');

        expect(mockPaymentRepo.update).toHaveBeenCalledWith('pay-1', { status: 'APROVADO' });
      });

      it('gateway compartilhado da Matriz (tenantId null) não restringe — serve qualquer tenant por desenho', async () => {
        mockPaymentRouterService.findProviderById.mockResolvedValue({ ...provider, tenantId: null });
        mockAdapter.validateWebhook.mockReturnValue(true);
        mockAdapter.processWebhook.mockReturnValue({ externalId: 'asaas-1', externalReference: 'pay-1', status: 'APROVADO' });
        mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', tenantId: 'tenant-QUALQUER', status: PaymentStatus.PENDENTE });

        await service.handleProvider('tpp-1', { payment: { id: 'asaas-1' } }, 'segredo-123');

        expect(mockPaymentRepo.update).toHaveBeenCalledWith('pay-1', { status: 'APROVADO' });
      });

      it('recarga de carteira (WalletTopup) de outro tenant nunca é confirmada por um gateway alheio', async () => {
        mockPaymentRouterService.findProviderById.mockResolvedValue({ ...provider, tenantId: 'tenant-B' });
        mockAdapter.validateWebhook.mockReturnValue(true);
        mockAdapter.processWebhook.mockReturnValue({ externalId: 'asaas-1', externalReference: 'topup-de-outro-tenant', status: 'APROVADO' });
        mockPaymentRepo.findOne.mockResolvedValue(null); // não é payment de corrida
        mockWalletsService.findTopupByExternalReference.mockResolvedValue({ id: 'topup-1', tenantId: 'tenant-A' });

        await service.handleProvider('tpp-1', { payment: { id: 'asaas-1' } }, 'segredo-123');

        expect(mockWalletsService.confirmarRecargaPix).not.toHaveBeenCalled();
      });
    });
  });

  // Certificação de produção (Financeiro — fechamento Go-Live, FASE 19,
  // achado real): gateways reentregam webhooks fora de ordem (retry de rede,
  // fila do próprio provedor). Um evento antigo chegando DEPOIS de um mais
  // recente já processado não pode regredir o pagamento — sem esta trava,
  // um OVERDUE atrasado voltava um pagamento já ESTORNADO pra PENDENTE, e um
  // CONFIRMED atrasado reabria o despacho de uma corrida já cancelada.
  describe('webhook fora de ordem não regride estado terminal/aprovado (achado real — Fase 19)', () => {
    it('handleAsaas: evento OVERDUE atrasado não regride um pagamento já ESTORNADO', async () => {
      mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', status: PaymentStatus.ESTORNADO });
      mockSettingsRepo.findOne.mockResolvedValue(null);

      await service.handleAsaas({ event: 'PAYMENT_OVERDUE', payment: { id: 'asaas-1', status: 'OVERDUE', value: 100, netValue: 95, externalReference: 'pay-1' } });

      expect(mockPaymentRepo.update).not.toHaveBeenCalled();
    });

    it('handleAsaas: evento CONFIRMED atrasado não regride um pagamento já CANCELADO, nem redespacha a corrida', async () => {
      mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', status: PaymentStatus.CANCELADO, rideId: 'corrida-1' });
      mockSettingsRepo.findOne.mockResolvedValue(null);

      await service.handleAsaas({ event: 'PAYMENT_CONFIRMED', payment: { id: 'asaas-1', status: 'CONFIRMED', value: 100, netValue: 95, externalReference: 'pay-1' } });

      expect(mockPaymentRepo.update).not.toHaveBeenCalled();
      expect(mockPaymentsService.settleIfApproved).not.toHaveBeenCalled();
      expect(mockCorridasService.iniciarDespachoSeAprovado).not.toHaveBeenCalled();
    });

    it('handleAsaas: evento OVERDUE atrasado não regride um pagamento já APROVADO', async () => {
      mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', status: PaymentStatus.APROVADO });
      mockSettingsRepo.findOne.mockResolvedValue(null);

      await service.handleAsaas({ event: 'PAYMENT_OVERDUE', payment: { id: 'asaas-1', status: 'OVERDUE', value: 100, netValue: 95, externalReference: 'pay-1' } });

      expect(mockPaymentRepo.update).not.toHaveBeenCalled();
    });

    it('handleAsaas: um pagamento APROVADO ainda pode avançar pra ESTORNADO (chargeback legítimo)', async () => {
      mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', status: PaymentStatus.APROVADO });
      mockSettingsRepo.findOne.mockResolvedValue(null);

      await service.handleAsaas({ event: 'PAYMENT_REFUNDED', payment: { id: 'asaas-1', status: 'REFUNDED', value: 100, netValue: 95, externalReference: 'pay-1' } });

      expect(mockPaymentRepo.update).toHaveBeenCalledWith('pay-1', { status: PaymentStatus.ESTORNADO });
    });

    it('handleProvider: evento PENDENTE atrasado não regride um pagamento já ESTORNADO', async () => {
      const provider = { id: 'tpp-1', fornecedor: 'ASAAS', ambiente: 'Sandbox', webhookSecret: 'segredo-123', tenantId: null };
      const mockAdapter = { validateWebhook: jest.fn().mockReturnValue(true), processWebhook: jest.fn().mockReturnValue({ externalId: 'asaas-1', externalReference: 'pay-1', status: 'PENDENTE' }), getStatus: jest.fn() };
      mockSettingsRepo.findOne.mockResolvedValue(null);
      mockPaymentRouterService.findProviderById.mockResolvedValue(provider);
      mockProviderRegistry.get.mockReturnValue(mockAdapter);
      mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', tenantId: 'tenant-A', status: PaymentStatus.ESTORNADO });

      await service.handleProvider('tpp-1', { payment: { id: 'asaas-1' } }, 'segredo-123');

      expect(mockPaymentRepo.update).not.toHaveBeenCalled();
    });
  });
});
