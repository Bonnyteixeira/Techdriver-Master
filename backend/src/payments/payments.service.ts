import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Payment, PaymentStatus } from './entities/payment.entity';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { BillingPlansService } from '../billing-plans/billing-plans.service';

@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(Payment)
    private readonly repo: Repository<Payment>,
    private readonly auditLogsService: AuditLogsService,
    private readonly billingPlansService: BillingPlansService,
  ) {}

  async create(dto: CreatePaymentDto): Promise<Payment> {
    const existing = await this.repo.findOne({ where: { rideId: dto.rideId } });
    if (existing) throw new BadRequestException('Pagamento já registrado para esta corrida');
    // RN-MON-001/002: divisão dinâmica pelo BillingPlan do tenant
    const { comissaoPlataforma: platformFee, valorMotorista: driverAmount } =
      await this.billingPlansService.calculateCommission(dto.tenantId, dto.amount);
    const payment = this.repo.create({ ...dto, platformFee, driverAmount, status: PaymentStatus.PROCESSANDO });
    const saved = await this.repo.save(payment);
    await this.repo.update(saved.id, { status: PaymentStatus.APROVADO });
    // RN-BD-003: auditoria de movimentação financeira
    void this.auditLogsService.log({
      tenantId: dto.tenantId,
      userId: dto.passengerId,
      action: 'PAYMENT_PROCESSED',
      resource: 'payments',
      resourceId: saved.id,
    });
    return this.findOne(saved.id);
  }

  async findOne(id: string): Promise<Payment> {
    const payment = await this.repo.findOne({ where: { id } });
    if (!payment) throw new NotFoundException('Pagamento não encontrado');
    return payment;
  }

  async findAll(tenantId?: string, page = 1, limit = 20) {
    const q = this.repo.createQueryBuilder('p');
    if (tenantId) q.where('p.tenant_id = :tenantId', { tenantId });
    const total = await q.getCount();
    const data = await q.skip((page - 1) * limit).take(limit).orderBy('p.created_at', 'DESC').getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async refund(id: string, reason: string): Promise<Payment> {
    const payment = await this.findOne(id);
    if (payment.status !== PaymentStatus.APROVADO) {
      throw new BadRequestException('Apenas pagamentos aprovados podem ser estornados');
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
    return this.findOne(id);
  }

  async getStats(tenantId?: string) {
    const q = this.repo.createQueryBuilder('p').select('SUM(p.amount)', 'total').addSelect('COUNT(*)', 'count');
    if (tenantId) q.where('p.tenant_id = :tenantId', { tenantId });
    q.andWhere('p.status = :status', { status: PaymentStatus.APROVADO });
    return q.getRawOne();
  }
}
