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

const mockPaymentRepo = { findOne: jest.fn(), update: jest.fn() };
const mockSettingsRepo = { findOne: jest.fn(), update: jest.fn(), create: jest.fn(), save: jest.fn() };
const mockProviderRegistry = { get: jest.fn(), isImplementado: jest.fn() };
const mockPaymentRouterService = { resolveChain: jest.fn(), findProviderById: jest.fn() };
const mockPaymentsService = { settleIfApproved: jest.fn() };
const mockWalletsService = {
  findTopupByExternalReference: jest.fn().mockResolvedValue(null),
  findTopupByExternalId: jest.fn().mockResolvedValue(null),
  confirmarRecargaPix: jest.fn(),
};
const mockCorridasService = { iniciarDespachoSeAprovado: jest.fn() };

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
      ],
    }).compile();

    service = module.get(WebhooksService);
    jest.clearAllMocks();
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
  });
});
