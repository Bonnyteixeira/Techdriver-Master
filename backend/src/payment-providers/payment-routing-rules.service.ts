import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { PaymentRoutingRule } from './entities/payment-routing-rule.entity';
import { UpsertRoutingRuleDto } from './dto/upsert-routing-rule.dto';

// Payment Routing Engine — Fase 1: uma linha por (tenant, contexto, método),
// com até 4 gateways em cadeia de prioridade. Herança Matriz → Franquia: uma
// franquia sem regra própria usa a regra global (tenant_id NULL) via
// PaymentRouterService.resolveChain — este service só cuida do CRUD.
@Injectable()
export class PaymentRoutingRulesService {
  constructor(
    @InjectRepository(PaymentRoutingRule)
    private readonly repo: Repository<PaymentRoutingRule>,
  ) {}

  async list(tenantId: string | null): Promise<PaymentRoutingRule[]> {
    return this.repo.find({ where: { tenantId: tenantId ?? IsNull() }, order: { contexto: 'ASC', metodoPagamento: 'ASC' } });
  }

  async upsert(tenantId: string | null, dto: UpsertRoutingRuleDto): Promise<PaymentRoutingRule> {
    const existente = await this.repo.findOne({ where: { tenantId: tenantId ?? IsNull(), contexto: dto.contexto, metodoPagamento: dto.metodoPagamento } });
    const payload = {
      tenantId,
      contexto: dto.contexto,
      metodoPagamento: dto.metodoPagamento,
      gatewayPrioridade1: dto.gatewayPrioridade1 ?? null,
      gatewayPrioridade2: dto.gatewayPrioridade2 ?? null,
      gatewayPrioridade3: dto.gatewayPrioridade3 ?? null,
      gatewayPrioridade4: dto.gatewayPrioridade4 ?? null,
      ativo: dto.ativo ?? true,
    };
    if (existente) {
      await this.repo.update(existente.id, payload);
      return (await this.repo.findOne({ where: { id: existente.id } }))!;
    }
    return this.repo.save(this.repo.create(payload));
  }

  async remove(id: string): Promise<void> {
    const rule = await this.repo.findOne({ where: { id } });
    if (!rule) throw new NotFoundException('Regra de roteamento não encontrada');
    await this.repo.delete(id);
  }
}
