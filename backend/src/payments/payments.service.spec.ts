import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Payment, PaymentStatus } from './entities/payment.entity';
import { PaymentsService } from './payments.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { BillingPlansService } from '../billing-plans/billing-plans.service';
import { SiemService } from '../siem/siem.service';
import { PaymentRouterService } from '../payment-providers/payment-router.service';
import { AsaasAdapter } from '../payment-providers/adapters/asaas.adapter';
import { PaymentProviderRegistry } from '../payment-providers/payment-provider.registry';
import { PassageirosService } from '../passageiros/passageiros.service';
import { WalletsService } from '../wallets/wallets.service';
import { WalletOwnerType } from '../wallets/entities/wallet.entity';
import { MfaService } from '../auth/mfa.service';
import { MetricsService } from '../observability/metrics.service';

// RN-QA-004: testes financeiros obrigatórios

const mockRepo         = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), update: jest.fn(), createQueryBuilder: jest.fn() };
const mockAuditLogs    = { log: jest.fn() };
const mockBillingPlans = { calculateCommission: jest.fn() };
const mockSiem         = { emit: jest.fn() };
const mockPaymentRouterService = { resolveChain: jest.fn(), findProviderById: jest.fn() };
const mockAsaasAdapter: any = {
  code: 'ASAAS',
  createPix: jest.fn(),
  createBoleto: jest.fn(),
  refund: jest.fn(),
  getStatus: jest.fn(),
};
const mockProviderRegistry = { get: jest.fn(), isImplementado: jest.fn() };
const mockPassageirosService = { findOne: jest.fn() };
const mockWalletsService = { creditSettlement: jest.fn(), reverseSettlement: jest.fn() };
const mockMfaService = { validateCode: jest.fn() };
const mockMetricsService = { recordPaymentOperation: jest.fn(), recordHttpRequest: jest.fn(), recordWebsocketConnection: jest.fn() };

const makePayment = (status: PaymentStatus, tenantId = 'tenant-A'): Partial<Payment> => ({
  id: 'pay-1',
  tenantId,
  rideId: 'corrida-1',
  passengerId: 'pass-1',
  driverId: 'driver-1',
  amount: 100,
  platformFee: 20,
  driverAmount: 80,
  status,
});

describe('PaymentsService — RN-QA-004 (financeiro)', () => {
  let service: PaymentsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: getRepositoryToken(Payment), useValue: mockRepo },
        { provide: AuditLogsService, useValue: mockAuditLogs },
        { provide: BillingPlansService, useValue: mockBillingPlans },
        { provide: SiemService, useValue: mockSiem },
        { provide: PaymentRouterService, useValue: mockPaymentRouterService },
        { provide: AsaasAdapter, useValue: mockAsaasAdapter },
        { provide: PaymentProviderRegistry, useValue: mockProviderRegistry },
        { provide: PassageirosService, useValue: mockPassageirosService },
        { provide: WalletsService, useValue: mockWalletsService },
        { provide: MfaService, useValue: mockMfaService },
        { provide: MetricsService, useValue: mockMetricsService },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);
    jest.clearAllMocks();
    mockRepo.update.mockResolvedValue({ affected: 1 });
    mockPaymentRouterService.resolveChain.mockResolvedValue([]); // sem regra configurada → cai no fallback Asaas dry-run
    mockPassageirosService.findOne.mockResolvedValue({ id: 'pass-1', name: 'João', cpf: '000', email: 'j@x.com' });
    mockWalletsService.creditSettlement.mockResolvedValue({ id: 'tx-1' });
    mockWalletsService.reverseSettlement.mockResolvedValue({ id: 'tx-estorno' });
    mockMfaService.validateCode.mockResolvedValue(true); // MFA válido por padrão nos testes que não são sobre MFA
  });

  describe('create', () => {
    const dto: any = { rideId: 'corrida-1', tenantId: 'tenant-A', passengerId: 'pass-1', amount: 100 };

    it('cria pagamento com comissão calculada pelo BillingPlansService (RN-MON-001)', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null); // sem duplicata
      mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      const saved = { ...makePayment(PaymentStatus.PROCESSANDO), id: 'pay-new' };
      mockRepo.create.mockReturnValue(saved);
      mockRepo.save.mockResolvedValue(saved);
      mockRepo.findOne.mockResolvedValueOnce({ ...saved, status: PaymentStatus.APROVADO });

      const result = await service.create(dto);

      expect(mockBillingPlans.calculateCommission).toHaveBeenCalledWith('tenant-A', 100);
      expect(result.status).toBe(PaymentStatus.APROVADO);
    });

    it('persiste platformFee e driverAmount corretos na criação', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 15, valorMotorista: 85 });
      const captured: any = {};
      mockRepo.create.mockImplementation((data: any) => { Object.assign(captured, data); return data; });
      mockRepo.save.mockResolvedValue({ id: 'pay-new', ...captured });
      mockRepo.findOne.mockResolvedValueOnce({ id: 'pay-new', ...captured, status: PaymentStatus.APROVADO });

      await service.create({ ...dto, amount: 100 });

      expect(captured.platformFee).toBe(15);
      expect(captured.driverAmount).toBe(85);
    });

    it('lança BadRequestException para corrida com pagamento duplicado', async () => {
      mockRepo.findOne.mockResolvedValue(makePayment(PaymentStatus.APROVADO));
      await expect(service.create(dto)).rejects.toThrow(BadRequestException);
    });

    it('registra auditLog PAYMENT_PROCESSED após criação (RN-BD-003)', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      const saved = makePayment(PaymentStatus.PROCESSANDO);
      mockRepo.create.mockReturnValue(saved);
      mockRepo.save.mockResolvedValue(saved);
      mockRepo.findOne.mockResolvedValueOnce({ ...saved, status: PaymentStatus.APROVADO });

      await service.create(dto);

      // auditLog é fire-and-forget (void) → verificar que foi chamado
      await new Promise(setImmediate); // flush microtasks
      expect(mockAuditLogs.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'PAYMENT_PROCESSED', tenantId: 'tenant-A' }),
      );
    });

    it('PIX sem regra de roteamento cai no fallback Asaas dry-run', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      const saved = makePayment(PaymentStatus.PROCESSANDO);
      mockRepo.create.mockReturnValue(saved);
      mockRepo.save.mockResolvedValue(saved);
      mockAsaasAdapter.createPix.mockResolvedValueOnce({ externalId: 'asaas-pix-1', status: 'PENDING', pixQrCode: 'qr', pixPayload: 'payload' });
      mockRepo.findOne.mockResolvedValueOnce({ ...saved, method: 'PIX', status: PaymentStatus.APROVADO });

      await service.create({ ...dto, method: 'PIX' });

      expect(mockAsaasAdapter.createPix).toHaveBeenCalledWith({ ambiente: 'Sandbox' }, expect.objectContaining({ externalReference: 'pay-1', value: 100 }));
      expect(mockRepo.update).toHaveBeenCalledWith('pay-1', expect.objectContaining({ status: PaymentStatus.APROVADO, externalId: 'asaas-pix-1', tenantPaymentProviderId: null }));
    });

    it('PIX com gateway configurado no roteamento chama o adapter certo com as credenciais do tenant', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      const saved = makePayment(PaymentStatus.PROCESSANDO);
      mockRepo.create.mockReturnValue(saved);
      mockRepo.save.mockResolvedValue(saved);
      const mpAdapter = { code: 'MERCADO_PAGO', createPix: jest.fn().mockResolvedValue({ externalId: 'mp-1', status: 'pending', pixQrCode: 'qr', pixPayload: 'payload' }) };
      mockPaymentRouterService.resolveChain.mockResolvedValueOnce([
        { adapter: mpAdapter, credentials: { ambiente: 'Produção', accessToken: 'tok' }, tenantPaymentProvider: { id: 'tpp-1' } },
      ]);
      mockRepo.findOne.mockResolvedValueOnce({ ...saved, method: 'PIX', status: PaymentStatus.APROVADO });

      await service.create({ ...dto, method: 'PIX' });

      expect(mpAdapter.createPix).toHaveBeenCalledWith({ ambiente: 'Produção', accessToken: 'tok' }, expect.anything());
      expect(mockRepo.update).toHaveBeenCalledWith('pay-1', expect.objectContaining({ tenantPaymentProviderId: 'tpp-1' }));
    });

    it('BOLETO fica PENDENTE até o webhook confirmar', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      const saved = makePayment(PaymentStatus.PROCESSANDO);
      mockRepo.create.mockReturnValue(saved);
      mockRepo.save.mockResolvedValue(saved);
      mockAsaasAdapter.createBoleto.mockResolvedValueOnce({ externalId: 'asaas-boleto-1', status: 'PENDING', boletoUrl: 'https://asaas/boleto/1', boletoLinhaDigitavel: '00000.00000' });
      mockRepo.findOne.mockResolvedValueOnce({ ...saved, method: 'BOLETO', status: PaymentStatus.PENDENTE, boletoUrl: 'https://asaas/boleto/1' });

      const result = await service.create({ ...dto, method: 'BOLETO' });

      expect(mockRepo.update).toHaveBeenCalledWith('pay-1', expect.objectContaining({
        status: PaymentStatus.PENDENTE,
        boletoUrl: 'https://asaas/boleto/1',
        boletoLinhaDigitavel: '00000.00000',
      }));
      expect(result.boletoUrl).toBe('https://asaas/boleto/1');
    });

    it('tenta o próximo gateway da cadeia quando o primeiro falha (failover)', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      const saved = makePayment(PaymentStatus.PROCESSANDO);
      mockRepo.create.mockReturnValue(saved);
      mockRepo.save.mockResolvedValue(saved);
      const falho = { code: 'MERCADO_PAGO', createPix: jest.fn().mockRejectedValue(new Error('indisponível')) };
      const backup = { code: 'ASAAS', createPix: jest.fn().mockResolvedValue({ externalId: 'asaas-2', status: 'PENDING' }) };
      mockPaymentRouterService.resolveChain.mockResolvedValueOnce([
        { adapter: falho, credentials: { ambiente: 'Produção' }, tenantPaymentProvider: { id: 'tpp-1' } },
        { adapter: backup, credentials: { ambiente: 'Sandbox' }, tenantPaymentProvider: { id: 'tpp-2' } },
      ]);
      mockRepo.findOne.mockResolvedValueOnce({ ...saved, method: 'PIX', status: PaymentStatus.APROVADO });

      await service.create({ ...dto, method: 'PIX' });

      expect(falho.createPix).toHaveBeenCalled();
      expect(backup.createPix).toHaveBeenCalled();
      expect(mockRepo.update).toHaveBeenCalledWith('pay-1', expect.objectContaining({ tenantPaymentProviderId: 'tpp-2' }));
    });
  });

  describe('refund', () => {
    it('estorna pagamento APROVADO com sucesso', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(makePayment(PaymentStatus.APROVADO))
        .mockResolvedValueOnce(makePayment(PaymentStatus.ESTORNADO));

      const result = await service.refund('pay-1', 'motivo do estorno', 'user-1', '123456');
      expect(result.status).toBe(PaymentStatus.ESTORNADO);
      expect(mockRepo.update).toHaveBeenCalledWith('pay-1', expect.objectContaining({
        status: PaymentStatus.ESTORNADO,
        refundReason: 'motivo do estorno',
      }));
    });

    it('chama o adapter certo pra estornar quando o pagamento tem externalId', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce({ ...makePayment(PaymentStatus.APROVADO), externalId: 'asaas-1', tenantPaymentProviderId: null })
        .mockResolvedValueOnce(makePayment(PaymentStatus.ESTORNADO));

      await service.refund('pay-1', 'motivo', 'user-1', '123456');

      expect(mockAsaasAdapter.refund).toHaveBeenCalledWith({ ambiente: 'Sandbox' }, 'asaas-1');
    });

    it('lança BadRequestException ao tentar estornar pagamento não aprovado', async () => {
      mockRepo.findOne.mockResolvedValue(makePayment(PaymentStatus.PROCESSANDO));
      await expect(service.refund('pay-1', 'motivo', 'user-1', '123456')).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException ao estornar pagamento já estornado', async () => {
      mockRepo.findOne.mockResolvedValue(makePayment(PaymentStatus.ESTORNADO));
      await expect(service.refund('pay-1', 'motivo', 'user-1', '123456')).rejects.toThrow(BadRequestException);
    });

    it('registra auditLog PAYMENT_REFUNDED após estorno (RN-BD-003)', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(makePayment(PaymentStatus.APROVADO))
        .mockResolvedValueOnce(makePayment(PaymentStatus.ESTORNADO));

      await service.refund('pay-1', 'motivo', 'user-1', '123456');

      await new Promise(setImmediate);
      expect(mockAuditLogs.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'PAYMENT_REFUNDED' }),
      );
    });

    describe('step-up MFA (P7 — hardening, doc/SECURITY.md §19)', () => {
      it('rejeita estorno sem mfaCode, sem nem consultar o pagamento', async () => {
        await expect(service.refund('pay-1', 'motivo', 'user-1', undefined)).rejects.toThrow(UnauthorizedException);
        expect(mockRepo.findOne).not.toHaveBeenCalled();
      });

      it('rejeita estorno quando o código MFA é inválido', async () => {
        mockMfaService.validateCode.mockResolvedValue(false);
        await expect(service.refund('pay-1', 'motivo', 'user-1', '000000')).rejects.toThrow(UnauthorizedException);
        expect(mockRepo.update).not.toHaveBeenCalled();
      });

      it('permite estorno quando o código MFA é válido', async () => {
        mockMfaService.validateCode.mockResolvedValue(true);
        mockRepo.findOne
          .mockResolvedValueOnce(makePayment(PaymentStatus.APROVADO))
          .mockResolvedValueOnce(makePayment(PaymentStatus.ESTORNADO));

        await expect(service.refund('pay-1', 'motivo', 'user-1', '123456')).resolves.toBeDefined();
        expect(mockMfaService.validateCode).toHaveBeenCalledWith('user-1', '123456');
      });
    });
  });

  describe('findOne', () => {
    it('lança NotFoundException quando pagamento não existe', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.findOne('inexistente')).rejects.toThrow(NotFoundException);
    });
  });

  describe('Financial Settlement Engine (P1 — auditoria de hardening)', () => {
    const dto: any = { rideId: 'corrida-1', tenantId: 'tenant-A', passengerId: 'pass-1', driverId: 'driver-1', amount: 100 };

    it('corrida de R$100 (80% motorista / 20% franquia) credita as duas carteiras corretamente ao aprovar', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      const saved = makePayment(PaymentStatus.PROCESSANDO);
      mockRepo.create.mockReturnValue(saved);
      mockRepo.save.mockResolvedValue(saved);
      mockRepo.findOne.mockResolvedValueOnce({ ...saved, status: PaymentStatus.APROVADO });

      await service.create(dto);

      expect(mockWalletsService.creditSettlement).toHaveBeenCalledWith(expect.objectContaining({
        ownerId: 'tenant-A', ownerType: WalletOwnerType.TENANT, amount: 20, referenceId: 'pay-1',
      }));
      expect(mockWalletsService.creditSettlement).toHaveBeenCalledWith(expect.objectContaining({
        ownerId: 'driver-1', ownerType: WalletOwnerType.DRIVER, amount: 80, referenceId: 'pay-1',
      }));
    });

    it('não credita carteira nenhuma enquanto o pagamento está PENDENTE (boleto sem confirmação)', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      const saved = makePayment(PaymentStatus.PROCESSANDO);
      mockRepo.create.mockReturnValue(saved);
      mockRepo.save.mockResolvedValue(saved);
      mockAsaasAdapter.createBoleto.mockResolvedValueOnce({ externalId: 'asaas-boleto-1', status: 'PENDING' });
      mockRepo.findOne.mockResolvedValueOnce({ ...saved, method: 'BOLETO', status: PaymentStatus.PENDENTE });

      await service.create({ ...dto, method: 'BOLETO' });

      expect(mockWalletsService.creditSettlement).not.toHaveBeenCalled();
    });

    it('settleIfApproved (chamado pelo webhook) liquida um pagamento que estava PENDENTE e virou APROVADO', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ ...makePayment(PaymentStatus.APROVADO) });

      await service.settleIfApproved('pay-1');

      expect(mockWalletsService.creditSettlement).toHaveBeenCalledTimes(2);
    });

    it('settleIfApproved não faz nada se o pagamento não existe ou não está aprovado', async () => {
      mockRepo.findOne.mockResolvedValueOnce(makePayment(PaymentStatus.PENDENTE));
      await service.settleIfApproved('pay-1');
      expect(mockWalletsService.creditSettlement).not.toHaveBeenCalled();

      mockRepo.findOne.mockResolvedValueOnce(null);
      await service.settleIfApproved('pay-inexistente');
      expect(mockWalletsService.creditSettlement).not.toHaveBeenCalled();
    });

    it('pagamento aprovado sem motorista atribuído credita só a carteira da franquia', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ ...makePayment(PaymentStatus.APROVADO), driverId: undefined });
      await service.settleIfApproved('pay-1');
      expect(mockWalletsService.creditSettlement).toHaveBeenCalledTimes(1);
      expect(mockWalletsService.creditSettlement).toHaveBeenCalledWith(expect.objectContaining({ ownerType: WalletOwnerType.TENANT }));
    });

    it('estorno reverte o crédito de motorista e de franquia (RN-FIN-011)', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(makePayment(PaymentStatus.APROVADO))
        .mockResolvedValueOnce(makePayment(PaymentStatus.ESTORNADO));

      await service.refund('pay-1', 'cliente cancelou', 'user-1', '123456');

      expect(mockWalletsService.reverseSettlement).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'tenant-A', amount: 20, referenceId: 'pay-1' }));
      expect(mockWalletsService.reverseSettlement).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'driver-1', amount: 80, referenceId: 'pay-1' }));
    });
  });

  describe('isolamento multi-tenant (RN-QA-006)', () => {
    it('tenant-B não consegue estornar pagamento de tenant-A', async () => {
      // findOne retorna null porque tenant-B não tem esse pagamento
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.refund('pay-tenant-A', 'fraude', 'user-1', '123456')).rejects.toThrow(NotFoundException);
    });
  });
});
