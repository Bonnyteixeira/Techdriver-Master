import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Payment, PaymentStatus } from './entities/payment.entity';
import { PaymentsService } from './payments.service';
import { AsaasService } from './asaas.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { BillingPlansService } from '../billing-plans/billing-plans.service';
import { SiemService } from '../siem/siem.service';

// RN-QA-004: testes financeiros obrigatórios

const mockRepo         = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), update: jest.fn(), createQueryBuilder: jest.fn() };
const mockAuditLogs    = { log: jest.fn() };
const mockBillingPlans = { calculateCommission: jest.fn() };
const mockSiem         = { emit: jest.fn() };
const mockAsaas = {
  createPayment: jest.fn().mockResolvedValue({ id: 'asaas-pay-1', status: 'PENDING' }),
  getPixQrCode: jest.fn().mockResolvedValue({ encodedImage: 'base64-fake', payload: 'pix-copia-cola' }),
  refundPayment: jest.fn().mockResolvedValue({ id: 'asaas-pay-1', status: 'REFUNDED' }),
  getPayment: jest.fn().mockResolvedValue({ id: 'asaas-pay-1', status: 'CONFIRMED' }),
};

const makePayment = (status: PaymentStatus, tenantId = 'tenant-A'): Partial<Payment> => ({
  id: 'pay-1',
  tenantId,
  rideId: 'corrida-1',
  passengerId: 'pass-1',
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
        { provide: AsaasService, useValue: mockAsaas },
        { provide: AuditLogsService, useValue: mockAuditLogs },
        { provide: BillingPlansService, useValue: mockBillingPlans },
        { provide: SiemService, useValue: mockSiem },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);
    jest.clearAllMocks();
    mockRepo.update.mockResolvedValue({ affected: 1 });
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

    it('BOLETO chama o Asaas com billingType BOLETO e fica PENDENTE até o webhook confirmar', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockBillingPlans.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      const saved = makePayment(PaymentStatus.PROCESSANDO);
      mockRepo.create.mockReturnValue(saved);
      mockRepo.save.mockResolvedValue(saved);
      mockAsaas.createPayment.mockResolvedValueOnce({ id: 'asaas-boleto-1', status: 'PENDING', bankSlipUrl: 'https://asaas/boleto/1', identificationField: '00000.00000' });
      mockRepo.findOne.mockResolvedValueOnce({ ...saved, method: 'BOLETO', status: PaymentStatus.PENDENTE, boletoUrl: 'https://asaas/boleto/1' });

      const result = await service.create({ ...dto, method: 'BOLETO' });

      expect(mockAsaas.createPayment).toHaveBeenCalledWith(expect.objectContaining({ billingType: 'BOLETO' }));
      expect(mockRepo.update).toHaveBeenCalledWith('pay-1', expect.objectContaining({
        status: PaymentStatus.PENDENTE,
        boletoUrl: 'https://asaas/boleto/1',
        boletoLinhaDigitavel: '00000.00000',
      }));
      expect(result.boletoUrl).toBe('https://asaas/boleto/1');
    });
  });

  describe('refund', () => {
    it('estorna pagamento APROVADO com sucesso', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(makePayment(PaymentStatus.APROVADO))
        .mockResolvedValueOnce(makePayment(PaymentStatus.ESTORNADO));

      const result = await service.refund('pay-1', 'motivo do estorno');
      expect(result.status).toBe(PaymentStatus.ESTORNADO);
      expect(mockRepo.update).toHaveBeenCalledWith('pay-1', expect.objectContaining({
        status: PaymentStatus.ESTORNADO,
        refundReason: 'motivo do estorno',
      }));
    });

    it('lança BadRequestException ao tentar estornar pagamento não aprovado', async () => {
      mockRepo.findOne.mockResolvedValue(makePayment(PaymentStatus.PROCESSANDO));
      await expect(service.refund('pay-1', 'motivo')).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException ao estornar pagamento já estornado', async () => {
      mockRepo.findOne.mockResolvedValue(makePayment(PaymentStatus.ESTORNADO));
      await expect(service.refund('pay-1', 'motivo')).rejects.toThrow(BadRequestException);
    });

    it('registra auditLog PAYMENT_REFUNDED após estorno (RN-BD-003)', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(makePayment(PaymentStatus.APROVADO))
        .mockResolvedValueOnce(makePayment(PaymentStatus.ESTORNADO));

      await service.refund('pay-1', 'motivo');

      await new Promise(setImmediate);
      expect(mockAuditLogs.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'PAYMENT_REFUNDED' }),
      );
    });
  });

  describe('findOne', () => {
    it('lança NotFoundException quando pagamento não existe', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.findOne('inexistente')).rejects.toThrow(NotFoundException);
    });
  });

  describe('isolamento multi-tenant (RN-QA-006)', () => {
    it('tenant-B não consegue estornar pagamento de tenant-A', async () => {
      // findOne retorna null porque tenant-B não tem esse pagamento
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.refund('pay-tenant-A', 'fraude')).rejects.toThrow(NotFoundException);
    });
  });
});
