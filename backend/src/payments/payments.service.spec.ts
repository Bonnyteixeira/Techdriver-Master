import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Payment, PaymentStatus, PaymentMethod } from './entities/payment.entity';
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
import { PassengerCardToken } from '../security/entities/passenger-card-token.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { Role } from '../roles/roles.enum';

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
const mockCardTokenRepo = { findOne: jest.fn() };
const mockCorridasRepo = { findOne: jest.fn() };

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
        { provide: getRepositoryToken(PassengerCardToken), useValue: mockCardTokenRepo },
        { provide: getRepositoryToken(Corrida), useValue: mockCorridasRepo },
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
      mockRepo.findOne.mockResolvedValueOnce({ ...saved, method: 'PIX', status: PaymentStatus.PENDENTE });

      await service.create({ ...dto, method: 'PIX' });

      expect(mockAsaasAdapter.createPix).toHaveBeenCalledWith({ ambiente: 'Sandbox' }, expect.objectContaining({ externalReference: 'pay-1', value: 100 }));
      // PIX nunca vira APROVADO na hora de gerar o QR — só quando o webhook
      // confirmar o pagamento de verdade (achado real: antes ficava
      // APROVADO aqui mesmo sem o passageiro ter pago nada).
      expect(mockRepo.update).toHaveBeenCalledWith('pay-1', expect.objectContaining({ status: PaymentStatus.PENDENTE, externalId: 'asaas-pix-1', tenantPaymentProviderId: null }));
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
      mockRepo.findOne.mockResolvedValueOnce({ ...saved, method: 'PIX', status: PaymentStatus.PENDENTE });

      await service.create({ ...dto, method: 'PIX' });

      expect(mpAdapter.createPix).toHaveBeenCalledWith({ ambiente: 'Produção', accessToken: 'tok' }, expect.anything());
      expect(mockRepo.update).toHaveBeenCalledWith('pay-1', expect.objectContaining({ tenantPaymentProviderId: 'tpp-1', status: PaymentStatus.PENDENTE }));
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
      mockRepo.findOne.mockResolvedValueOnce({ ...saved, method: 'PIX', status: PaymentStatus.PENDENTE });

      await service.create({ ...dto, method: 'PIX' });

      expect(falho.createPix).toHaveBeenCalled();
      expect(backup.createPix).toHaveBeenCalled();
      expect(mockRepo.update).toHaveBeenCalledWith('pay-1', expect.objectContaining({ tenantPaymentProviderId: 'tpp-2', status: PaymentStatus.PENDENTE }));
    });
  });

  // Certificação de produção (achado CRÍTICO real): POST /payments é
  // acessível a TENANT_ADMIN/MANAGER (franquia), mas dto.tenantId/
  // passengerId/driverId/rideId eram 100% controlados pelo cliente sem
  // NENHUMA validação cruzada — uma franquia forjava Payment pra qualquer
  // tenantId, com rideId inventado (nunca existiu como Corrida), aprovado na
  // hora pra DINHEIRO/CARTEIRA. Agora create() recebe `requester` e valida
  // a Corrida referenciada de verdade.
  describe('create — validação de posse contra a Corrida real (requester)', () => {
    const franqueadoA = { sub: 'op-1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
    const franqueadoB = { sub: 'op-2', role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
    const master = { sub: 'm-1', role: Role.MASTER_ADMIN, tenantId: undefined };

    it('rejeita quando o rideId não corresponde a nenhuma Corrida real (forjado)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(null);
      await expect(
        service.create({ rideId: 'rideId-forjado', tenantId: 'tenant-A', passengerId: 'pass-1', amount: 999999 } as any, franqueadoA),
      ).rejects.toThrow(BadRequestException);
      expect(mockRepo.save).not.toHaveBeenCalled();
    });

    it('rejeita quando o tenantId do corpo diverge do tenant do requester (franquia trocando de tenant)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pass-1', motoristaId: null });
      await expect(
        // franqueadoB tenta pagar em nome do tenant-A usando uma corrida real do tenant-A
        service.create({ rideId: 'corrida-1', tenantId: 'tenant-A', passengerId: 'pass-1', amount: 100 } as any, franqueadoB),
      ).rejects.toThrow(BadRequestException); // corrida.tenantId (A) !== requester.tenantId (B)
      expect(mockRepo.save).not.toHaveBeenCalled();
    });

    it('rejeita quando o passengerId do corpo não é o passageiro real da corrida', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pass-REAL', motoristaId: null });
      await expect(
        service.create({ rideId: 'corrida-1', tenantId: 'tenant-A', passengerId: 'pass-FORJADO', amount: 100 } as any, franqueadoA),
      ).rejects.toThrow(BadRequestException);
    });

    it('driverId do corpo é sempre ignorado — usa o motoristaId real da Corrida', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pass-1', motoristaId: 'driver-REAL' });
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      const captured: any = {};
      mockRepo.create.mockImplementation((data: any) => { Object.assign(captured, data); return data; });
      mockRepo.save.mockResolvedValue({ id: 'pay-new', ...captured });
      mockRepo.findOne.mockResolvedValueOnce({ id: 'pay-new', ...captured, status: PaymentStatus.APROVADO });

      await service.create(
        { rideId: 'corrida-1', tenantId: 'tenant-A', passengerId: 'pass-1', driverId: 'driver-FORJADO', amount: 100 } as any,
        franqueadoA,
      );

      expect(captured.driverId).toBe('driver-REAL');
    });

    it('amount do corpo é ignorado quando a Corrida já tem valorTotal — usa o valor real (Fechamento pra produção 2026-09-22)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pass-1', motoristaId: 'driver-REAL', valorTotal: 42.5 });
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 8.5, valorMotorista: 34 });
      const captured: any = {};
      mockRepo.create.mockImplementation((data: any) => { Object.assign(captured, data); return data; });
      mockRepo.save.mockResolvedValue({ id: 'pay-new', ...captured });
      mockRepo.findOne.mockResolvedValueOnce({ id: 'pay-new', ...captured, status: PaymentStatus.APROVADO });

      // franquia declara um amount muito menor que o valorTotal real da corrida
      await service.create(
        { rideId: 'corrida-1', tenantId: 'tenant-A', passengerId: 'pass-1', amount: 1 } as any,
        franqueadoA,
      );

      expect(captured.amount).toBe(42.5);
      expect(mockBillingPlans.calculateCommission).toHaveBeenCalledWith('tenant-A', 42.5);
    });

    it('amount do corpo é aceito quando a Corrida ainda não tem valorTotal definido', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pass-1', motoristaId: null, valorTotal: null });
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      const captured: any = {};
      mockRepo.create.mockImplementation((data: any) => { Object.assign(captured, data); return data; });
      mockRepo.save.mockResolvedValue({ id: 'pay-new', ...captured });
      mockRepo.findOne.mockResolvedValueOnce({ id: 'pay-new', ...captured, status: PaymentStatus.APROVADO });

      await service.create({ rideId: 'corrida-1', tenantId: 'tenant-A', passengerId: 'pass-1', amount: 100 } as any, franqueadoA);

      expect(captured.amount).toBe(100);
    });

    it('franquia sem tenantId vinculado é recusada (fail-closed)', async () => {
      await expect(
        service.create({ rideId: 'corrida-1', tenantId: 'tenant-A', passengerId: 'pass-1', amount: 100 } as any, { sub: 'x', role: Role.FRANCHISEE, tenantId: null }),
      ).rejects.toThrow(ForbiddenException);
      expect(mockCorridasRepo.findOne).not.toHaveBeenCalled();
    });

    it('MASTER_ADMIN ainda precisa que rideId/tenantId sejam consistentes com uma Corrida real', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pass-1', motoristaId: null });
      await expect(
        // Master informa tenantId errado (B) pra uma corrida que é do tenant A
        service.create({ rideId: 'corrida-1', tenantId: 'tenant-B', passengerId: 'pass-1', amount: 100 } as any, master),
      ).rejects.toThrow(BadRequestException);
    });

    it('chamada interna (sem requester, CorridasService.create) continua funcionando sem validar contra a Corrida', async () => {
      // Mesma cadeia dos testes de "create" acima — sem requester, o
      // comportamento é idêntico ao anterior (compat com CorridasService).
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      const saved = makePayment(PaymentStatus.PROCESSANDO);
      mockRepo.create.mockReturnValue(saved);
      mockRepo.save.mockResolvedValue(saved);
      mockRepo.findOne.mockResolvedValueOnce({ ...saved, status: PaymentStatus.APROVADO });

      await service.create({ rideId: 'corrida-1', tenantId: 'tenant-A', passengerId: 'pass-1', amount: 100 } as any);

      expect(mockCorridasRepo.findOne).not.toHaveBeenCalled();
    });
  });

  describe('refund', () => {
    it('estorna pagamento APROVADO com sucesso', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(makePayment(PaymentStatus.APROVADO))
        .mockResolvedValueOnce(makePayment(PaymentStatus.ESTORNADO));

      const result = await service.refund('pay-1', 'motivo do estorno', 'user-1', '123456');
      expect(result.status).toBe(PaymentStatus.ESTORNADO);
      expect(mockRepo.update).toHaveBeenCalledWith(
        { id: 'pay-1', status: PaymentStatus.APROVADO },
        expect.objectContaining({ status: PaymentStatus.ESTORNADO, refundReason: 'motivo do estorno' }),
      );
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
      mockRepo.update.mockResolvedValueOnce({ affected: 0 }); // UPDATE condicional não encontra linha com status=APROVADO
      await expect(service.refund('pay-1', 'motivo', 'user-1', '123456')).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException ao estornar pagamento já estornado', async () => {
      mockRepo.findOne.mockResolvedValue(makePayment(PaymentStatus.ESTORNADO));
      mockRepo.update.mockResolvedValueOnce({ affected: 0 });
      await expect(service.refund('pay-1', 'motivo', 'user-1', '123456')).rejects.toThrow(BadRequestException);
    });

    // Certificação de produção (Financeiro — fechamento Go-Live, achado real):
    // refund() fazia findOne() → checagem em memória → chamada ao gateway →
    // update() em passos separados — duplo clique/retry estornava DUAS VEZES
    // no gateway externo. UPDATE condicional (claim) agora reivindica a
    // transição atomicamente ANTES de chamar o adapter.
    it('corrida concorrente (duplo clique): a 2ª chamada não chega a tocar no gateway (achado crítico)', async () => {
      // Só UMA chamada a findOne() acontece neste caminho — o claim falha e
      // a função lança antes de chegar no `return this.findOne(id)` final.
      mockRepo.findOne.mockResolvedValueOnce({ ...makePayment(PaymentStatus.APROVADO), externalId: 'asaas-1', tenantPaymentProviderId: null });
      mockRepo.update.mockResolvedValueOnce({ affected: 0 }); // a 1ª requisição já ganhou a corrida e mudou o status

      await expect(service.refund('pay-1', 'motivo', 'user-1', '123456')).rejects.toThrow(BadRequestException);
      expect(mockAsaasAdapter.refund).not.toHaveBeenCalled();
    });

    it('se o gateway falhar após o claim, desfaz o status pra permitir nova tentativa (não fica preso em ESTORNADO sem o dinheiro ter voltado)', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ ...makePayment(PaymentStatus.APROVADO), externalId: 'asaas-1', tenantPaymentProviderId: null });
      mockAsaasAdapter.refund.mockRejectedValueOnce(new Error('gateway indisponível'));

      await expect(service.refund('pay-1', 'motivo', 'user-1', '123456')).rejects.toThrow('gateway indisponível');
      expect(mockRepo.update).toHaveBeenLastCalledWith('pay-1', { status: PaymentStatus.APROVADO });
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

  // Achado real construindo o fluxo de Confirmação e Pagamento: settle()
  // (chamado por create()/settleIfApproved) e CorridasService.finalizar()'s
  // liquidarRepasses() são DOIS motores de liquidação independentes que
  // creditavam a mesma carteira da franquia com `referenceId`s diferentes
  // (payment.id vs corrida.id) — a idempotência de creditSettlement (chave
  // referenceId+type) não pega essa duplicata. liquidarRepasses() já é real,
  // testado e usa o valor FINAL da corrida (não a estimativa usada aqui);
  // settle() foi desativado (vira no-op) pra não duplicar/divergir. Estes
  // testes agora travam esse comportamento em vez do antigo (que nunca
  // chegou a rodar contra uma corrida real em produção).
  describe('settle() desativado — liquidação é só CorridasService.finalizar() (achado real)', () => {
    const dto: any = { rideId: 'corrida-1', tenantId: 'tenant-A', passengerId: 'pass-1', driverId: 'driver-1', amount: 100 };

    it('create() aprovado não credita carteira nenhuma (liquidação fica a cargo de finalizar())', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      const saved = makePayment(PaymentStatus.PROCESSANDO);
      mockRepo.create.mockReturnValue(saved);
      mockRepo.save.mockResolvedValue(saved);
      mockRepo.findOne.mockResolvedValueOnce({ ...saved, status: PaymentStatus.APROVADO });

      await service.create(dto);

      expect(mockWalletsService.creditSettlement).not.toHaveBeenCalled();
    });

    it('settleIfApproved não credita carteira nenhuma mesmo pra pagamento aprovado', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ ...makePayment(PaymentStatus.APROVADO) });
      await service.settleIfApproved('pay-1');
      expect(mockWalletsService.creditSettlement).not.toHaveBeenCalled();
    });

    it('settleIfApproved não faz nada se o pagamento não existe ou não está aprovado', async () => {
      mockRepo.findOne.mockResolvedValueOnce(makePayment(PaymentStatus.PENDENTE));
      await service.settleIfApproved('pay-1');
      expect(mockWalletsService.creditSettlement).not.toHaveBeenCalled();

      mockRepo.findOne.mockResolvedValueOnce(null);
      await service.settleIfApproved('pay-inexistente');
      expect(mockWalletsService.creditSettlement).not.toHaveBeenCalled();
    });

    // TD-M01: refund() reverte pelo referenceId da LIQUIDAÇÃO (corrida.id =
    // payment.rideId), não pelo payment.id — antes nunca achava o crédito e o
    // estorno era um no-op silencioso. Também reverte o cashback do passageiro.
    it('refund() reverte retenção da franquia, repasse do motorista E cashback, por payment.rideId (TD-M01)', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(makePayment(PaymentStatus.APROVADO))
        .mockResolvedValueOnce(makePayment(PaymentStatus.ESTORNADO));

      await service.refund('pay-1', 'cliente cancelou', 'user-1', '123456');

      expect(mockWalletsService.reverseSettlement).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'tenant-A', amount: 20, referenceId: 'corrida-1' }));
      expect(mockWalletsService.reverseSettlement).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'driver-1', amount: 80, referenceId: 'corrida-1' }));
      expect(mockWalletsService.reverseSettlement).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'pass-1', referenceId: 'corrida-1', creditType: 'CASHBACK' }));
    });
  });

  describe('isolamento multi-tenant (RN-QA-006)', () => {
    it('tenant-B não consegue estornar pagamento de tenant-A', async () => {
      // findOne retorna null porque tenant-B não tem esse pagamento
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.refund('pay-tenant-A', 'fraude', 'user-1', '123456')).rejects.toThrow(NotFoundException);
    });
  });

  // Sprint de Hardening do Dashboard — Etapa 3: reconciliação payment ↔ corrida
  // no fechamento (todo método de pagamento, valor FINAL).
  describe('reconcileForFinalizedRide', () => {
    const base = {
      rideId: 'ride-1', tenantId: 't1', passengerId: 'p1', driverId: 'd1',
      valorTotal: 137.55, valorMotorista: 110.04, comissaoPlataforma: 27.51,
    };

    it('corrida em DINHEIRO sem payment: cria linha APROVADO com o valor final', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((x: any) => x);
      mockRepo.save.mockResolvedValue({});
      await service.reconcileForFinalizedRide({ ...base, metodo: 'DINHEIRO' });
      expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        rideId: 'ride-1', method: PaymentMethod.DINHEIRO, status: PaymentStatus.APROVADO,
        amount: 137.55, driverAmount: 110.04, platformFee: 27.51,
      }));
    });

    it('corrida em CARTEIRA sem payment: mapeia CARTEIRA_DIGITAL → CARTEIRA', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((x: any) => x);
      mockRepo.save.mockResolvedValue({});
      await service.reconcileForFinalizedRide({ ...base, metodo: 'CARTEIRA_DIGITAL' });
      expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({ method: PaymentMethod.CARTEIRA }));
    });

    // Pagamentos/carteiras: só o gateway confirma Pix/boleto/cartão — o
    // fechamento reconcilia o valor final, mas NUNCA marca APROVADO sozinho.
    it('payment de cartão ainda PENDENTE no gateway: reconcilia o valor final SEM marcar APROVADO', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'pay-1', status: PaymentStatus.PENDENTE, driverId: null });
      await service.reconcileForFinalizedRide({ ...base, metodo: 'CARTAO_CREDITO', valorTotal: 200, valorMotorista: 160, comissaoPlataforma: 40 });
      expect(mockRepo.update).toHaveBeenCalledWith('pay-1', expect.objectContaining({
        amount: 200, driverAmount: 160, platformFee: 40, driverId: 'd1',
      }));
      expect(mockRepo.update.mock.calls[0][1]).not.toHaveProperty('status');
    });

    it('Pix sem registro de pagamento: cria PENDENTE (sem confirmação do gateway)', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((x: any) => x);
      mockRepo.save.mockResolvedValue({});
      await service.reconcileForFinalizedRide({ ...base, metodo: 'PIX' });
      expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({ method: PaymentMethod.PIX, status: PaymentStatus.PENDENTE }));
    });

    it('não sobrescreve pagamento ESTORNADO (estado terminal de reversão)', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'pay-x', status: PaymentStatus.ESTORNADO });
      await service.reconcileForFinalizedRide({ ...base, metodo: 'PIX' });
      expect(mockRepo.update).not.toHaveBeenCalled();
      expect(mockRepo.save).not.toHaveBeenCalled();
    });

    it('idempotente: reprocessar converge pro mesmo update (sem duplicar linha)', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'pay-1', status: PaymentStatus.APROVADO, driverId: 'd1' });
      await service.reconcileForFinalizedRide({ ...base, metodo: 'PIX' });
      await service.reconcileForFinalizedRide({ ...base, metodo: 'PIX' });
      expect(mockRepo.save).not.toHaveBeenCalled();
      expect(mockRepo.update).toHaveBeenCalledTimes(2);
      expect(mockRepo.update).toHaveBeenLastCalledWith('pay-1', expect.objectContaining({ amount: 137.55 }));
    });
  });
});
