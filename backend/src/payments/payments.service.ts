import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Payment, PaymentMethod, PaymentStatus } from './entities/payment.entity';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { AsaasService } from './asaas.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { BillingPlansService } from '../billing-plans/billing-plans.service';
import { SiemService } from '../siem/siem.service';
import { SiemAction } from '../siem/entities/siem-event.entity';

@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(Payment)
    private readonly repo: Repository<Payment>,
    private readonly asaasService: AsaasService,
    private readonly auditLogsService: AuditLogsService,
    private readonly billingPlansService: BillingPlansService,
    private readonly siemService: SiemService,
  ) {}

  async create(dto: CreatePaymentDto): Promise<Payment> {
    const existing = await this.repo.findOne({ where: { rideId: dto.rideId } });
    if (existing) throw new BadRequestException('Pagamento já registrado para esta corrida');
    // RN-MON-001/002: divisão dinâmica pelo BillingPlan do tenant
    const { comissaoPlataforma: platformFee, valorMotorista: driverAmount } =
      await this.billingPlansService.calculateCommission(dto.tenantId, dto.amount);

    const payment = this.repo.create({ ...dto, platformFee, driverAmount, status: PaymentStatus.PROCESSANDO });
    const saved = await this.repo.save(payment);

    if (dto.method === PaymentMethod.PIX) {
      // Create Asaas PIX payment
      const asaasPayment = await this.asaasService.createPayment({
        customerId: dto.asaasCustomerId || `customer_${dto.passengerId}`,
        billingType: 'PIX',
        value: dto.amount,
        dueDate: new Date().toISOString().split('T')[0],
        description: `Corrida #${dto.rideId}`,
        externalReference: saved.id,
      });
      const pixData = await this.asaasService.getPixQrCode(asaasPayment.id);
      await this.repo.update(saved.id, {
        asaasPaymentId: asaasPayment.id,
        pixPayload: pixData.payload,
        pixQrCode: pixData.encodedImage,
        status: PaymentStatus.APROVADO,
      });
    } else if (dto.method === PaymentMethod.BOLETO) {
      await this.repo.update(saved.id, await this.criarBoleto(saved.id, dto.amount, dto.rideId, dto.passengerId, dto.asaasCustomerId));
    } else {
      await this.repo.update(saved.id, { status: PaymentStatus.APROVADO });
    }

    // RN-BD-003: auditoria de movimentação financeira
    void this.auditLogsService.log({
      tenantId: dto.tenantId,
      userId: dto.passengerId,
      action: 'PAYMENT_PROCESSED',
      resource: 'payments',
      resourceId: saved.id,
    });
    void this.siemService.emit({
      tenantId: dto.tenantId, userId: dto.passengerId, action: SiemAction.PAYMENT_PROCESSED,
      metadata: { paymentId: saved.id, amount: dto.amount, method: dto.method },
    });
    return this.findOne(saved.id);
  }

  // BOLETO — status fica PENDENTE até o webhook do Asaas confirmar o
  // pagamento de verdade (RN: diferente de PIX/cartão/dinheiro, que este
  // sistema aprova na hora — um boleto emitido não é dinheiro recebido).
  private async criarBoleto(paymentId: string, amount: number, rideId: string, passengerId: string, asaasCustomerId?: string): Promise<Partial<Payment>> {
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 3);
    const asaasPayment = await this.asaasService.createPayment({
      customerId: asaasCustomerId || `customer_${passengerId}`,
      billingType: 'BOLETO',
      value: amount,
      dueDate: dueDate.toISOString().split('T')[0],
      description: `Corrida #${rideId}`,
      externalReference: paymentId,
    });
    return {
      asaasPaymentId: asaasPayment.id,
      boletoUrl: asaasPayment.bankSlipUrl ?? null,
      boletoLinhaDigitavel: asaasPayment.identificationField ?? null,
      boletoVencimento: dueDate,
      status: PaymentStatus.PENDENTE,
    };
  }

  async findOne(id: string): Promise<Payment> {
    const payment = await this.repo.findOne({ where: { id } });
    if (!payment) throw new NotFoundException('Pagamento não encontrado');
    return payment;
  }

  async findAll(tenantId?: string, page = 1, limit = 20, method?: PaymentMethod) {
    const q = this.repo.createQueryBuilder('p');
    if (tenantId) q.where('p.tenant_id = :tenantId', { tenantId });
    if (method) q.andWhere('p.method = :method', { method });
    const total = await q.getCount();
    const data = await q.skip((page - 1) * limit).take(limit).orderBy('p.created_at', 'DESC').getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async refund(id: string, reason: string): Promise<Payment> {
    const payment = await this.findOne(id);
    if (payment.status !== PaymentStatus.APROVADO) {
      throw new BadRequestException('Apenas pagamentos aprovados podem ser estornados');
    }
    if (payment.asaasPaymentId) {
      await this.asaasService.refundPayment(payment.asaasPaymentId);
    }
    await this.repo.update(id, { status: PaymentStatus.ESTORNADO, refundReason: reason });
    // RN-BD-003: auditoria de estorno financeiro
    void this.auditLogsService.log({
      tenantId: payment.tenantId,
      userId: payment.passengerId,
      action: 'PAYMENT_REFUNDED',
      resource: 'payments',
      resourceId: id,
    });
    void this.siemService.emit({
      tenantId: payment.tenantId, userId: payment.passengerId, action: SiemAction.PAYMENT_REFUNDED,
      metadata: { paymentId: id, reason },
    });
    return this.findOne(id);
  }

  async getStats(tenantId?: string) {
    const q = this.repo.createQueryBuilder('p').select('SUM(p.amount)', 'total').addSelect('COUNT(*)', 'count');
    if (tenantId) q.where('p.tenant_id = :tenantId', { tenantId });
    q.andWhere('p.status = :status', { status: PaymentStatus.APROVADO });
    return q.getRawOne();
  }

  // Módulo Pagamentos — Tela "Falhas e Pendências": reenvia ao gateway um
  // pagamento que falhou/foi recusado/cancelado, repetindo o mesmo fluxo do
  // create() sem recalcular a divisão de comissão (já definida na tentativa original).
  async reprocess(id: string): Promise<Payment> {
    const payment = await this.findOne(id);
    if (![PaymentStatus.RECUSADO, PaymentStatus.CANCELADO, PaymentStatus.PENDENTE].includes(payment.status)) {
      throw new BadRequestException('Apenas pagamentos recusados, cancelados ou pendentes podem ser reprocessados');
    }
    await this.repo.update(id, { status: PaymentStatus.PROCESSANDO });

    if (payment.method === PaymentMethod.PIX) {
      const asaasPayment = await this.asaasService.createPayment({
        customerId: payment.asaasCustomerId || `customer_${payment.passengerId}`,
        billingType: 'PIX',
        value: Number(payment.amount),
        dueDate: new Date().toISOString().split('T')[0],
        description: `Reprocessamento — Corrida #${payment.rideId}`,
        externalReference: payment.id,
      });
      const pixData = await this.asaasService.getPixQrCode(asaasPayment.id);
      await this.repo.update(id, {
        asaasPaymentId: asaasPayment.id,
        pixPayload: pixData.payload,
        pixQrCode: pixData.encodedImage,
        status: PaymentStatus.APROVADO,
      });
    } else if (payment.method === PaymentMethod.BOLETO) {
      await this.repo.update(id, await this.criarBoleto(payment.id, Number(payment.amount), payment.rideId, payment.passengerId, payment.asaasCustomerId));
    } else {
      await this.repo.update(id, { status: PaymentStatus.APROVADO });
    }

    void this.auditLogsService.log({
      tenantId: payment.tenantId,
      userId: payment.passengerId,
      action: 'PAYMENT_REPROCESSED',
      resource: 'payments',
      resourceId: id,
    });
    return this.findOne(id);
  }

  // Tela "Conciliação": compara o registro local com o status/valor reportado
  // pelo gateway (Asaas) em tempo real.
  async getGatewayStatus(id: string): Promise<{ gatewayStatus: string; gatewayValue: number } | null> {
    const payment = await this.findOne(id);
    if (!payment.asaasPaymentId) return null;
    const remote = await this.asaasService.getPayment(payment.asaasPaymentId);
    return { gatewayStatus: remote.status, gatewayValue: Number(remote.value) };
  }
}
