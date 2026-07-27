import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, Repository } from 'typeorm';
import { MarketplaceProduct } from './entities/marketplace-product.entity';
import { MarketplaceServiceItem } from './entities/marketplace-service.entity';
import { MarketplaceBenefit } from './entities/marketplace-benefit.entity';
import { MarketplaceAgreement } from './entities/marketplace-agreement.entity';
import { MarketplaceInsurance } from './entities/marketplace-insurance.entity';
import { MarketplaceCourse } from './entities/marketplace-course.entity';
import { MarketplaceSubscription } from './entities/marketplace-subscription.entity';
import { MarketplaceOffer } from './entities/marketplace-offer.entity';
import { MarketplaceOrder } from './entities/marketplace-order.entity';
import { MarketplaceCommission, MarketplaceCommissionStatus } from './entities/marketplace-commission.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

// Catálogo do Marketplace — produtos/serviços/benefícios/convênios/seguros/
// cursos/assinaturas/ofertas/pedidos/comissões. Nomes denormalizados
// (parceiroNome/itemNome) são fornecidos pelo cliente na criação, mesmo
// comportamento do mock original — sem necessidade de lookup via join.
@Injectable()
export class MarketplaceCatalogService {
  constructor(
    @InjectRepository(MarketplaceProduct) private readonly productRepo: Repository<MarketplaceProduct>,
    @InjectRepository(MarketplaceServiceItem) private readonly serviceRepo: Repository<MarketplaceServiceItem>,
    @InjectRepository(MarketplaceBenefit) private readonly benefitRepo: Repository<MarketplaceBenefit>,
    @InjectRepository(MarketplaceAgreement) private readonly agreementRepo: Repository<MarketplaceAgreement>,
    @InjectRepository(MarketplaceInsurance) private readonly insuranceRepo: Repository<MarketplaceInsurance>,
    @InjectRepository(MarketplaceCourse) private readonly courseRepo: Repository<MarketplaceCourse>,
    @InjectRepository(MarketplaceSubscription) private readonly subscriptionRepo: Repository<MarketplaceSubscription>,
    @InjectRepository(MarketplaceOffer) private readonly offerRepo: Repository<MarketplaceOffer>,
    @InjectRepository(MarketplaceOrder) private readonly orderRepo: Repository<MarketplaceOrder>,
    @InjectRepository(MarketplaceCommission) private readonly commissionRepo: Repository<MarketplaceCommission>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private audit(tenantId: string, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId, userId, action, resource: 'marketplace_catalog', resourceId });
  }

  // scopeTenantId: undefined = sem restrição (Matriz); string = restringe o findOne ao
  // tenant do requester (mesmo padrão de marketplace.service.ts findOne(id, tenantId)) —
  // não-master nunca edita/remove registro de outro tenant.
  private crud<T extends { id: string; tenantId: string }>(repo: Repository<T>, auditPrefix: string) {
    return {
      list: async (tenantId?: string): Promise<T[]> => {
        const q = repo.createQueryBuilder('t').orderBy('t.created_at' as any, 'DESC');
        if (tenantId) q.where('t.tenant_id = :tenantId', { tenantId });
        return q.getMany();
      },
      create: async (tenantId: string, dto: Partial<T>, userId?: string): Promise<T> => {
        const entity = repo.create({ ...dto, tenantId } as DeepPartial<T>);
        const novo = await repo.save(entity);
        await this.audit(tenantId, userId, `${auditPrefix}_CRIACAO`, (novo as any).id);
        return novo;
      },
      update: async (id: string, dto: Partial<T>, scopeTenantId: string | undefined, userId?: string, action = `${auditPrefix}_EDICAO`): Promise<T> => {
        const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
        const atual = await repo.findOne({ where: where as any });
        if (!atual) throw new NotFoundException('Registro não encontrado');
        await repo.update(id, dto as any);
        await this.audit((atual as any).tenantId, userId, action, id);
        return repo.findOne({ where: { id } as any }) as Promise<T>;
      },
      remove: async (id: string, scopeTenantId: string | undefined, userId?: string): Promise<void> => {
        const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
        const atual = await repo.findOne({ where: where as any });
        if (!atual) throw new NotFoundException('Registro não encontrado');
        await repo.delete(id);
        await this.audit((atual as any).tenantId, userId, `${auditPrefix}_EXCLUSAO`, id);
      },
    };
  }

  products = this.crud(this.productRepo, 'MARKETPLACE_PRODUTO');
  services = this.crud(this.serviceRepo, 'MARKETPLACE_SERVICO');
  benefits = this.crud(this.benefitRepo, 'MARKETPLACE_BENEFICIO');
  agreements = this.crud(this.agreementRepo, 'MARKETPLACE_CONVENIO');
  insurances = this.crud(this.insuranceRepo, 'MARKETPLACE_SEGURO');
  courses = this.crud(this.courseRepo, 'MARKETPLACE_CURSO');
  subscriptions = this.crud(this.subscriptionRepo, 'MARKETPLACE_ASSINATURA');
  offers = this.crud(this.offerRepo, 'MARKETPLACE_OFERTA');

  async listOrders(tenantId?: string): Promise<MarketplaceOrder[]> {
    const q = this.orderRepo.createQueryBuilder('o').orderBy('o.created_at', 'DESC');
    if (tenantId) q.where('o.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createOrder(tenantId: string, dto: Partial<MarketplaceOrder>, userId?: string): Promise<MarketplaceOrder> {
    const count = await this.orderRepo.count();
    const numero = `PED-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;
    const novo = await this.orderRepo.save(this.orderRepo.create({ ...dto, tenantId, numero } as DeepPartial<MarketplaceOrder>));
    await this.audit(tenantId, userId, 'MARKETPLACE_PEDIDO_CRIACAO', novo.id);
    return novo;
  }

  async updateOrderStatus(id: string, status: MarketplaceOrder['status'], scopeTenantId: string | undefined, userId?: string): Promise<MarketplaceOrder> {
    const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
    const pedido = await this.orderRepo.findOne({ where: where as any });
    if (!pedido) throw new NotFoundException('Pedido não encontrado');
    await this.orderRepo.update(id, { status });
    await this.audit(pedido.tenantId, userId, `MARKETPLACE_PEDIDO_${status}`, id);
    return this.orderRepo.findOne({ where: { id } }) as Promise<MarketplaceOrder>;
  }

  async listCommissions(tenantId?: string): Promise<MarketplaceCommission[]> {
    const q = this.commissionRepo.createQueryBuilder('c').orderBy('c.created_at', 'DESC');
    if (tenantId) q.where('c.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createCommission(tenantId: string, dto: Partial<MarketplaceCommission>, userId?: string): Promise<MarketplaceCommission> {
    const nova = await this.commissionRepo.save(this.commissionRepo.create({ ...dto, tenantId } as DeepPartial<MarketplaceCommission>));
    await this.audit(tenantId, userId, 'MARKETPLACE_COMISSAO_CRIACAO', nova.id);
    return nova;
  }

  async markCommissionPaid(id: string, scopeTenantId: string | undefined, userId?: string): Promise<MarketplaceCommission> {
    const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
    const comissao = await this.commissionRepo.findOne({ where: where as any });
    if (!comissao) throw new NotFoundException('Comissão não encontrada');
    await this.commissionRepo.update(id, { status: MarketplaceCommissionStatus.PAGA });
    await this.audit(comissao.tenantId, userId, 'MARKETPLACE_COMISSAO_PAGA', id);
    return this.commissionRepo.findOne({ where: { id } }) as Promise<MarketplaceCommission>;
  }

  async removeCommission(id: string, scopeTenantId: string | undefined, userId?: string): Promise<void> {
    const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
    const comissao = await this.commissionRepo.findOne({ where: where as any });
    if (!comissao) throw new NotFoundException('Comissão não encontrada');
    await this.commissionRepo.delete(id);
    await this.audit(comissao.tenantId, userId, 'MARKETPLACE_COMISSAO_EXCLUSAO', id);
  }
}
