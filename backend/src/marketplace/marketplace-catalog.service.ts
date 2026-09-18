import { BadRequestException, ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, DeepPartial, Repository } from 'typeorm';
import { MarketplaceProduct, MarketplaceItemStatus } from './entities/marketplace-product.entity';
import { MarketplaceServiceItem } from './entities/marketplace-service.entity';
import { MarketplaceBenefit } from './entities/marketplace-benefit.entity';
import { MarketplaceAgreement } from './entities/marketplace-agreement.entity';
import { MarketplaceInsurance } from './entities/marketplace-insurance.entity';
import { MarketplaceCourse } from './entities/marketplace-course.entity';
import { MarketplaceSubscription } from './entities/marketplace-subscription.entity';
import { MarketplaceOffer, MarketplaceOfferDiscountType } from './entities/marketplace-offer.entity';
import { MarketplaceOrder, MarketplaceOrderStatus, MarketplaceOrderItemType } from './entities/marketplace-order.entity';
import { MarketplaceCommission, MarketplaceCommissionStatus } from './entities/marketplace-commission.entity';
import { MarketplacePartner, PartnerStatus } from './entities/marketplace-partner.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const money = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const ORDER_TRANSICOES: Record<MarketplaceOrderStatus, MarketplaceOrderStatus[]> = {
  [MarketplaceOrderStatus.PENDENTE]: [MarketplaceOrderStatus.PAGO, MarketplaceOrderStatus.CANCELADO],
  [MarketplaceOrderStatus.PAGO]: [MarketplaceOrderStatus.PROCESSANDO, MarketplaceOrderStatus.CANCELADO],
  [MarketplaceOrderStatus.PROCESSANDO]: [MarketplaceOrderStatus.CONCLUIDO, MarketplaceOrderStatus.CANCELADO],
  [MarketplaceOrderStatus.CONCLUIDO]: [],
  [MarketplaceOrderStatus.CANCELADO]: [],
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function assertUuid(id: string, recurso: string): void {
  if (!UUID_RE.test(String(id))) throw new NotFoundException(`${recurso} não encontrado`);
}

function assertEnum<T extends Record<string, string>>(e: T, v: unknown, campo: string): T[keyof T] {
  if (typeof v !== 'string' || !Object.values(e).includes(v)) {
    throw new BadRequestException(`${campo} inválido — use ${Object.values(e).join(', ')}`);
  }
  return v as T[keyof T];
}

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
    @InjectRepository(MarketplacePartner) private readonly partnerRepo: Repository<MarketplacePartner>,
    private readonly auditLogsService: AuditLogsService,
    private readonly dataSource: DataSource,
  ) {}

  private audit(tenantId: string, userId: string | undefined, action: string, resourceId: string, metadata?: Record<string, unknown>) {
    return this.auditLogsService.log({ tenantId, userId, action, resource: 'marketplace_catalog', resourceId, metadata: metadata ?? null });
  }

  private map23505(e: unknown, msg: string) {
    if ((e as { code?: string })?.code === '23505') return new ConflictException(msg);
    if ((e as { code?: string })?.code === '23514') return new UnprocessableEntityException('Valor fora do intervalo permitido.');
    return e;
  }

  // CRUD genérico dos itens de catálogo — o `update` tira do dto tudo que o
  // cliente não deve controlar diretamente.
  private crud<T extends { id: string; tenantId: string }>(repo: Repository<T>, auditPrefix: string, dupMsg = 'Registro duplicado.') {
    const strip = (dto: Record<string, unknown>) => {
      const { id: _i, tenantId: _t, createdAt: _c, updatedAt: _u, ...rest } = dto;
      return rest;
    };
    return {
      list: async (tenantId?: string): Promise<T[]> => {
        const q = repo.createQueryBuilder('t').orderBy('t.created_at' as never, 'DESC');
        if (tenantId) q.where('t.tenant_id = :tenantId', { tenantId });
        return q.getMany();
      },
      create: async (tenantId: string, dto: Partial<T>, userId?: string): Promise<T> => {
        if (!tenantId) throw new BadRequestException('Franquia (tenantId) obrigatória.');
        try {
          const novo = await repo.save(repo.create({ ...strip(dto as Record<string, unknown>), tenantId } as DeepPartial<T>));
          await this.audit(tenantId, userId, `${auditPrefix}_CRIACAO`, (novo as { id: string }).id);
          return novo;
        } catch (e) { throw this.map23505(e, dupMsg); }
      },
      update: async (id: string, dto: Partial<T>, scopeTenantId: string | undefined, userId?: string, action = `${auditPrefix}_EDICAO`): Promise<T> => {
        const where = (scopeTenantId ? { id, tenantId: scopeTenantId } : { id }) as never;
        const atual = await repo.findOne({ where });
        if (!atual) throw new NotFoundException('Registro não encontrado');
        try {
          await repo.update(id, strip(dto as Record<string, unknown>) as never);
        } catch (e) { throw this.map23505(e, dupMsg); }
        await this.audit((atual as { tenantId: string }).tenantId, userId, action, id);
        return repo.findOne({ where: { id } as never }) as Promise<T>;
      },
      remove: async (id: string, scopeTenantId: string | undefined, userId?: string): Promise<void> => {
        const where = (scopeTenantId ? { id, tenantId: scopeTenantId } : { id }) as never;
        const atual = await repo.findOne({ where });
        if (!atual) throw new NotFoundException('Registro não encontrado');
        await repo.delete(id);
        await this.audit((atual as { tenantId: string }).tenantId, userId, `${auditPrefix}_EXCLUSAO`, id);
      },
    };
  }

  products = this.crud(this.productRepo, 'MARKETPLACE_PRODUTO', 'Já existe um produto com este SKU nesta franquia.');
  services = this.crud(this.serviceRepo, 'MARKETPLACE_SERVICO');
  benefits = this.crud(this.benefitRepo, 'MARKETPLACE_BENEFICIO');
  agreements = this.crud(this.agreementRepo, 'MARKETPLACE_CONVENIO');
  insurances = this.crud(this.insuranceRepo, 'MARKETPLACE_SEGURO');
  courses = this.crud(this.courseRepo, 'MARKETPLACE_CURSO');
  subscriptions = this.crud(this.subscriptionRepo, 'MARKETPLACE_ASSINATURA');
  offers = this.crud(this.offerRepo, 'MARKETPLACE_OFERTA');

  // ── oferta: resolve o item (produto/serviço) e faz snapshot do nome ────
  private async resolverItem(tipo: string, itemId: string, tenantId: string): Promise<{ nome: string }> {
    if (tipo === 'PRODUTO') {
      const p = await this.productRepo.findOne({ where: { id: itemId } });
      if (!p || p.tenantId !== tenantId) throw new NotFoundException('Produto não encontrado nesta franquia.');
      return { nome: p.nome };
    }
    const s = await this.serviceRepo.findOne({ where: { id: itemId } });
    if (!s || s.tenantId !== tenantId) throw new NotFoundException('Serviço não encontrado nesta franquia.');
    return { nome: s.nome };
  }

  async createOffer(tenantId: string, dto: { nome: string; descricao?: string; tipoAlvo: string; itemId: string; tipoDesconto: string; desconto: number; validade?: string; quantidade?: number; disponibilidade?: Record<string, string>; status?: string }, userId?: string): Promise<MarketplaceOffer> {
    if (!tenantId) throw new BadRequestException('Franquia (tenantId) obrigatória.');
    const item = await this.resolverItem(dto.tipoAlvo, dto.itemId, tenantId);
    const entity: DeepPartial<MarketplaceOffer> = {
      tenantId, nome: dto.nome, descricao: dto.descricao ?? undefined,
      tipoAlvo: dto.tipoAlvo as MarketplaceOffer['tipoAlvo'], itemId: dto.itemId, itemNome: item.nome,
      tipoDesconto: dto.tipoDesconto as MarketplaceOffer['tipoDesconto'], desconto: dto.desconto,
      validade: dto.validade ?? undefined, quantidade: dto.quantidade ?? null,
      ...(dto.disponibilidade ? { disponibilidade: dto.disponibilidade as unknown as MarketplaceOffer['disponibilidade'] } : {}),
      ...(dto.status ? { status: dto.status as MarketplaceOffer['status'] } : {}),
    };
    try {
      const nova = await this.offerRepo.save(this.offerRepo.create(entity));
      await this.audit(tenantId, userId, 'MARKETPLACE_OFERTA_CRIACAO', nova.id);
      return nova;
    } catch (e) { throw this.map23505(e, 'Oferta duplicada.'); }
  }

  async updateOffer(id: string, dto: Partial<Record<string, unknown>>, scope: string | undefined, userId?: string): Promise<MarketplaceOffer> {
    const where = (scope ? { id, tenantId: scope } : { id }) as never;
    const atual = await this.offerRepo.findOne({ where });
    if (!atual) throw new NotFoundException('Oferta não encontrada');
    const { id: _i, tenantId: _t, itemNome: _n, quantidadeUsada: _qu, ...patch } = dto;
    if (patch.itemId || patch.tipoAlvo) {
      const item = await this.resolverItem((patch.tipoAlvo as string) ?? atual.tipoAlvo, (patch.itemId as string) ?? atual.itemId, atual.tenantId);
      patch.itemNome = item.nome;
    }
    await this.offerRepo.update(id, patch as never);
    await this.audit(atual.tenantId, userId, 'MARKETPLACE_OFERTA_EDICAO', id);
    return this.offerRepo.findOne({ where: { id } as never }) as Promise<MarketplaceOffer>;
  }

  // ── produto/serviço com dependência não podem ser hard-deleted ──────────
  async removeProduct(id: string, scope: string | undefined, userId?: string): Promise<void> {
    const where = (scope ? { id, tenantId: scope } : { id }) as never;
    const p = await this.productRepo.findOne({ where });
    if (!p) throw new NotFoundException('Produto não encontrado');
    const pedidos = await this.orderRepo.count({ where: { itemId: id } });
    if (pedidos > 0) throw new ConflictException(`Produto tem ${pedidos} pedido(s) no histórico. Inative-o em vez de excluir.`);
    await this.productRepo.delete(id);
    await this.audit(p.tenantId, userId, 'MARKETPLACE_PRODUTO_EXCLUSAO', id);
  }
  async removeService(id: string, scope: string | undefined, userId?: string): Promise<void> {
    const where = (scope ? { id, tenantId: scope } : { id }) as never;
    const s = await this.serviceRepo.findOne({ where });
    if (!s) throw new NotFoundException('Serviço não encontrado');
    const pedidos = await this.orderRepo.count({ where: { itemId: id } });
    if (pedidos > 0) throw new ConflictException(`Serviço tem ${pedidos} pedido(s) no histórico. Inative-o em vez de excluir.`);
    await this.serviceRepo.delete(id);
    await this.audit(s.tenantId, userId, 'MARKETPLACE_SERVICO_EXCLUSAO', id);
  }

  /* ═══════════════════════════════ PEDIDOS ═══════════════════════════════ */

  async listOrders(tenantId?: string): Promise<MarketplaceOrder[]> {
    const q = this.orderRepo.createQueryBuilder('o').orderBy('o.created_at', 'DESC');
    if (tenantId) q.where('o.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  // GATE 9 — motor comercial: item resolvido e snapshot pelo backend, estoque e
  // oferta consumidos atomicamente, número por tenant.
  async createOrder(
    tenantId: string,
    dto: { clienteNome: string; tipoItem: string; itemId: string; formaPagamento: string; ofertaId?: string; parceiroId?: string },
    userId?: string,
  ): Promise<MarketplaceOrder> {
    if (!tenantId) throw new BadRequestException('Franquia (tenantId) obrigatória.');
    const tipoItem = assertEnum(MarketplaceOrderItemType, dto.tipoItem, 'tipoItem');

    return this.dataSource.transaction(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`mkt-order-${tenantId}`]);

      // 1 · resolve e trava o item
      let itemNome: string; let precoBase: number; let comissaoPct = 0;
      if (tipoItem === MarketplaceOrderItemType.PRODUTO) {
        const prod = await m.createQueryBuilder(MarketplaceProduct, 'p').setLock('pessimistic_write').where('p.id = :id', { id: dto.itemId }).getOne();
        if (!prod || prod.tenantId !== tenantId) throw new NotFoundException('Produto não encontrado nesta franquia.');
        if (prod.status !== MarketplaceItemStatus.ATIVO) throw new UnprocessableEntityException('Produto inativo — não pode ser vendido.');
        if (Number(prod.quantidade) <= 0) throw new UnprocessableEntityException('Produto sem estoque.');
        itemNome = prod.nome;
        precoBase = money(Number(prod.precoPromocional && Number(prod.precoPromocional) > 0 ? prod.precoPromocional : prod.preco));
        comissaoPct = Number(prod.comissaoPercentual) || 0;
        await m.update(MarketplaceProduct, prod.id, { quantidade: () => 'quantidade - 1' } as never);
      } else {
        const svc = await m.findOne(MarketplaceServiceItem, { where: { id: dto.itemId } });
        if (!svc || svc.tenantId !== tenantId) throw new NotFoundException('Serviço não encontrado nesta franquia.');
        if (svc.status !== MarketplaceItemStatus.ATIVO) throw new UnprocessableEntityException('Serviço inativo — não pode ser vendido.');
        itemNome = svc.nome;
        precoBase = money(Number(svc.valor));
      }

      // 2 · parceiro (opcional) — snapshot + validação de tenant/status
      let parceiroNome: string | null = null;
      if (dto.parceiroId) {
        const parc = await m.findOne(MarketplacePartner, { where: { id: dto.parceiroId } });
        if (!parc || parc.tenantId !== tenantId) throw new NotFoundException('Parceiro não encontrado nesta franquia.');
        if ([PartnerStatus.SUSPENSO, PartnerStatus.ENCERRADO].includes(parc.status)) {
          throw new UnprocessableEntityException(`Parceiro ${parc.status.toLowerCase()} — não pode receber vendas.`);
        }
        parceiroNome = parc.name;
      }

      // 3 · oferta (opcional) — trava, valida e consome a cota
      let desconto = 0; let ofertaId: string | null = null;
      if (dto.ofertaId) {
        const of = await m.createQueryBuilder(MarketplaceOffer, 'o').setLock('pessimistic_write').where('o.id = :id', { id: dto.ofertaId }).getOne();
        if (!of || of.tenantId !== tenantId) throw new NotFoundException('Oferta não encontrada nesta franquia.');
        if (of.status !== MarketplaceItemStatus.ATIVO) throw new UnprocessableEntityException('Oferta inativa.');
        if (of.itemId !== dto.itemId || String(of.tipoAlvo) !== String(tipoItem)) throw new UnprocessableEntityException('Oferta não se aplica a este item.');
        if (of.validade && of.validade < new Date().toISOString().slice(0, 10)) throw new UnprocessableEntityException('Oferta expirada.');
        if (of.quantidade != null && Number(of.quantidadeUsada) >= Number(of.quantidade)) throw new UnprocessableEntityException('Oferta esgotada.');
        desconto = of.tipoDesconto === MarketplaceOfferDiscountType.PERCENTUAL
          ? money(precoBase * (Number(of.desconto) / 100))
          : money(Number(of.desconto));
        desconto = Math.min(desconto, precoBase);
        await m.update(MarketplaceOffer, of.id, { quantidadeUsada: () => 'quantidade_usada + 1' } as never);
        ofertaId = of.id;
      }

      const valor = money(precoBase - desconto);

      // 4 · número por tenant
      const [{ n }] = await m.query('SELECT count(*)::int n FROM marketplace_orders WHERE tenant_id = $1', [tenantId]);
      const numero = `PED-${new Date().getFullYear()}-${tenantId.slice(0, 8)}-${String(Number(n) + 1).padStart(5, '0')}`;

      let novo: MarketplaceOrder;
      try {
        novo = await m.save(m.create(MarketplaceOrder, {
          tenantId, numero, clienteNome: dto.clienteNome, tipoItem, itemId: dto.itemId, itemNome,
          subtotal: precoBase, desconto, valor, comissaoPercentual: comissaoPct,
          parceiroId: dto.parceiroId ?? null, parceiroNome, ofertaId,
          formaPagamento: assertEnum({ PIX: 'PIX', CARTAO_CREDITO: 'CARTAO_CREDITO', CARTAO_DEBITO: 'CARTAO_DEBITO', SALDO_CARTEIRA: 'SALDO_CARTEIRA', BOLETO: 'BOLETO' }, dto.formaPagamento, 'formaPagamento') as never,
          status: MarketplaceOrderStatus.PENDENTE,
        }));
      } catch (e) { throw this.map23505(e, 'Número de pedido já em uso.'); }
      void this.audit(tenantId, userId, 'MARKETPLACE_PEDIDO_CRIACAO', novo.id, { valor, desconto });
      return novo;
    });
  }

  async updateOrderStatus(id: string, statusRaw: unknown, scopeTenantId: string | undefined, userId?: string): Promise<MarketplaceOrder> {
    assertUuid(id, 'Pedido'); const alvo = assertEnum(MarketplaceOrderStatus, statusRaw, 'status');
    return this.dataSource.transaction(async (m) => {
      const ped = await m.createQueryBuilder(MarketplaceOrder, 'o').setLock('pessimistic_write').where('o.id = :id', { id }).getOne();
      if (!ped || (scopeTenantId && ped.tenantId !== scopeTenantId)) throw new NotFoundException('Pedido não encontrado');
      if (ped.status === alvo) throw new ConflictException(`Pedido já está em ${alvo}.`);
      if (!ORDER_TRANSICOES[ped.status].includes(alvo)) {
        throw new UnprocessableEntityException(`Transição ${ped.status} → ${alvo} não permitida.`);
      }

      if (alvo === MarketplaceOrderStatus.PAGO) {
        // gera a comissão do parceiro (derivada do snapshot do pedido) — 1 só
        if (ped.parceiroId && Number(ped.comissaoPercentual) > 0) {
          const jaTem = await m.findOne(MarketplaceCommission, { where: { pedidoId: ped.id, parceiroId: ped.parceiroId } });
          if (!jaTem) {
            const gerado = money(Number(ped.valor) * (Number(ped.comissaoPercentual) / 100));
            await m.save(m.create(MarketplaceCommission, {
              tenantId: ped.tenantId, parceiroId: ped.parceiroId, parceiroNome: ped.parceiroNome ?? '—',
              itemNome: ped.itemNome, percentual: Number(ped.comissaoPercentual), valorFixo: 0,
              pedidoId: ped.id, valorGerado: gerado, baseCalculo: Number(ped.valor),
              status: MarketplaceCommissionStatus.PENDENTE,
            }));
          }
        }
        // receita oficial na Controladoria
        const [row] = await m.query(
          `INSERT INTO controladoria_lancamentos (tenant_id, tipo, descricao, categoria, valor, data, competencia, recorrente)
           VALUES ($1,'RECEITA',$2,'Marketplace',$3,now()::date,now()::date,false) RETURNING id`,
          [ped.tenantId, `Pedido ${ped.numero}`, Number(ped.valor)]);
        await m.update(MarketplaceOrder, id, { status: alvo, pagoEm: new Date(), controladoriaLancamentoId: row.id });
      } else if (alvo === MarketplaceOrderStatus.CANCELADO) {
        // devolve estoque e cota de oferta
        if (ped.tipoItem === MarketplaceOrderItemType.PRODUTO) {
          await m.update(MarketplaceProduct, ped.itemId, { quantidade: () => 'quantidade + 1' } as never).catch(() => undefined);
        }
        if (ped.ofertaId) {
          await m.update(MarketplaceOffer, ped.ofertaId, { quantidadeUsada: () => 'GREATEST(quantidade_usada - 1, 0)' } as never).catch(() => undefined);
        }
        // cancela comissão PENDENTE do pedido; se já foi paga, mantém (dinheiro saiu)
        await m.delete(MarketplaceCommission, { pedidoId: ped.id, status: MarketplaceCommissionStatus.PENDENTE });
        // reverte a receita na Controladoria se o pedido já estava pago
        if (ped.controladoriaLancamentoId) {
          await m.query('DELETE FROM controladoria_lancamentos WHERE id = $1', [ped.controladoriaLancamentoId]);
        }
        await m.update(MarketplaceOrder, id, { status: alvo, canceladoEm: new Date(), controladoriaLancamentoId: null });
      } else {
        await m.update(MarketplaceOrder, id, { status: alvo });
      }
      void this.audit(ped.tenantId, userId, `MARKETPLACE_PEDIDO_${alvo}`, id);
      return { ...ped, status: alvo } as MarketplaceOrder;
    });
  }

  /* ══════════════════════════════ COMISSÕES ══════════════════════════════ */

  async listCommissions(tenantId?: string): Promise<MarketplaceCommission[]> {
    const q = this.commissionRepo.createQueryBuilder('c').orderBy('c.created_at', 'DESC');
    if (tenantId) q.where('c.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  // GATE 9 — comissão manual: valorGerado DERIVADO. Precedência: valorFixo →
  // percentual × valor do pedido → comissão do pedido × valor do pedido.
  async createCommission(
    tenantId: string,
    dto: { pedidoId?: string; parceiroId?: string; parceiroNome?: string; itemNome?: string; percentual?: number; valorFixo?: number },
    userId?: string,
  ): Promise<MarketplaceCommission> {
    if (!tenantId) throw new BadRequestException('Franquia (tenantId) obrigatória.');
    let pedido: MarketplaceOrder | null = null;
    if (dto.pedidoId) {
      pedido = await this.orderRepo.findOne({ where: { id: dto.pedidoId } });
      if (!pedido || pedido.tenantId !== tenantId) throw new NotFoundException('Pedido não encontrado nesta franquia.');
    }
    if (dto.parceiroId) {
      const parc = await this.partnerRepo.findOne({ where: { id: dto.parceiroId } });
      if (!parc || parc.tenantId !== tenantId) throw new NotFoundException('Parceiro não encontrado nesta franquia.');
      dto.parceiroNome = parc.name;
    }

    const base = pedido ? Number(pedido.valor) : null;
    let valorGerado: number;
    if (dto.valorFixo && Number(dto.valorFixo) > 0) valorGerado = money(Number(dto.valorFixo));
    else if (dto.percentual && Number(dto.percentual) > 0) {
      if (base == null) throw new UnprocessableEntityException('Comissão percentual exige um pedido para calcular a base.');
      valorGerado = money(base * (Number(dto.percentual) / 100));
    } else if (pedido && Number(pedido.comissaoPercentual) > 0) {
      valorGerado = money(Number(pedido.valor) * (Number(pedido.comissaoPercentual) / 100));
      dto.percentual = Number(pedido.comissaoPercentual);
    } else {
      throw new UnprocessableEntityException('Informe valorFixo, percentual (com pedido) ou vincule um pedido com comissão configurada.');
    }

    try {
      const nova = await this.commissionRepo.save(this.commissionRepo.create({
        tenantId, parceiroId: dto.parceiroId ?? null, parceiroNome: dto.parceiroNome ?? '—',
        itemNome: dto.itemNome ?? pedido?.itemNome ?? '—',
        percentual: Number(dto.percentual ?? 0), valorFixo: Number(dto.valorFixo ?? 0),
        pedidoId: dto.pedidoId ?? null, valorGerado, baseCalculo: base,
        status: MarketplaceCommissionStatus.PENDENTE,
      }));
      await this.audit(tenantId, userId, 'MARKETPLACE_COMISSAO_CRIACAO', nova.id, { valorGerado });
      return nova;
    } catch (e) { throw this.map23505(e, 'Já existe comissão para este pedido e parceiro.'); }
  }

  async markCommissionPaid(id: string, scopeTenantId: string | undefined, userId?: string): Promise<MarketplaceCommission> {
    assertUuid(id, 'Comissão');
    return this.dataSource.transaction(async (m) => {
      const com = await m.createQueryBuilder(MarketplaceCommission, 'c').setLock('pessimistic_write').where('c.id = :id', { id }).getOne();
      if (!com || (scopeTenantId && com.tenantId !== scopeTenantId)) throw new NotFoundException('Comissão não encontrada');
      if (com.status === MarketplaceCommissionStatus.PAGA) throw new ConflictException('Comissão já está paga.');
      // despesa oficial na Controladoria
      const [row] = await m.query(
        `INSERT INTO controladoria_lancamentos (tenant_id, tipo, descricao, categoria, valor, data, competencia, recorrente)
         VALUES ($1,'DESPESA',$2,'Comissão Marketplace',$3,now()::date,now()::date,false) RETURNING id`,
        [com.tenantId, `Comissão ${com.parceiroNome} (${com.itemNome})`, Number(com.valorGerado)]);
      await m.update(MarketplaceCommission, id, { status: MarketplaceCommissionStatus.PAGA, pagoEm: new Date(), controladoriaLancamentoId: row.id });
      void this.audit(com.tenantId, userId, 'MARKETPLACE_COMISSAO_PAGA', id);
      return { ...com, status: MarketplaceCommissionStatus.PAGA } as MarketplaceCommission;
    });
  }

  async removeCommission(id: string, scopeTenantId: string | undefined, userId?: string): Promise<void> {
    assertUuid(id, 'Comissão');
    const where = (scopeTenantId ? { id, tenantId: scopeTenantId } : { id }) as never;
    const com = await this.commissionRepo.findOne({ where });
    if (!com) throw new NotFoundException('Comissão não encontrada');
    if (com.status === MarketplaceCommissionStatus.PAGA) {
      throw new ConflictException('Comissão paga não pode ser excluída (histórico financeiro).');
    }
    await this.commissionRepo.delete(id);
    await this.audit(com.tenantId, userId, 'MARKETPLACE_COMISSAO_EXCLUSAO', id);
  }
}
