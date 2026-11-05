import { executarComoRede } from '../common/rls/rls-context';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { PaymentRoutingRule } from './entities/payment-routing-rule.entity';
import { TenantPaymentProvider } from './entities/tenant-payment-provider.entity';
import { UpsertRoutingRuleDto } from './dto/upsert-routing-rule.dto';
import { assertTenantAccess, ScopedRequester } from '../common/utils/tenant-scope.util';
import { assertMetodoPermitidoNoContexto } from './payment-router.service';

// Payment Routing Engine — Fase 1: uma linha por (tenant, contexto, método),
// com até 4 gateways em cadeia de prioridade. Herança Matriz → Franquia: uma
// franquia sem regra própria usa a regra global (tenant_id NULL) via
// PaymentRouterService.resolveChain — este service só cuida do CRUD.
@Injectable()
export class PaymentRoutingRulesService {
  constructor(
    @InjectRepository(PaymentRoutingRule)
    private readonly repo: Repository<PaymentRoutingRule>,
    @InjectRepository(TenantPaymentProvider)
    private readonly providersRepo: Repository<TenantPaymentProvider>,
  ) {}

  async list(tenantId: string | null): Promise<PaymentRoutingRule[]> {
    return this.repo.find({ where: { tenantId: tenantId ?? IsNull() }, order: { contexto: 'ASC', metodoPagamento: 'ASC' } });
  }

  // Certificação de produção (achado CRÍTICO real — redirecionamento de
  // pagamento entre tenants): nada validava que gatewayPrioridade1..4
  // apontassem pra um TenantPaymentProvider do MESMO tenant desta regra (ou
  // de rede, tenant_id NULL). Uma franquia que soubesse/adivinhasse o UUID do
  // gateway de OUTRA franquia conseguia apontar a própria regra de roteamento
  // pra ele — PaymentRouterService.resolveChain() resolvia esse provider sem
  // checar posse, e a cobrança real (PIX/cartão/boleto) passava a cair na
  // conta do gateway de outra operação: dinheiro pago pelo passageiro da
  // franquia A caindo na conta Asaas/Stripe da franquia B.
  private async assertGatewaysPertencemAoTenant(tenantId: string | null, ids: (string | null | undefined)[]): Promise<void> {
    const providerIds = ids.filter((id): id is string => !!id);
    if (providerIds.length === 0) return;
    // RLS Fase C: a regra da franquia pode apontar para o gateway de REDE
    // (tenant_id NULL), invisível a ela no banco — elevação declarada só para
    // esta checagem de pertencimento, que continua abaixo na aplicação.
    const providers = await executarComoRede('pagamentos:checagem-de-gateway',
      () => this.providersRepo.find({ where: { id: In(providerIds) } }));
    const porId = new Map(providers.map((p) => [p.id, p]));
    for (const id of providerIds) {
      const provider = porId.get(id);
      // provider.tenantId null = gateway de rede/Matriz, compartilhado por
      // desenho — qualquer tenant pode apontar pra ele.
      if (!provider || (provider.tenantId !== null && provider.tenantId !== tenantId)) {
        throw new BadRequestException('Um dos gateways selecionados não existe ou não pertence a esta operação.');
      }
    }
  }

  async upsert(tenantId: string | null, dto: UpsertRoutingRuleDto): Promise<PaymentRoutingRule> {
    // CAP-13 — a regra não pode nascer com um método que o contexto não aceita
    // (ex.: BOLETO em CORRIDA, D3): o roteador recusaria em todo uso.
    assertMetodoPermitidoNoContexto(dto.contexto, dto.metodoPagamento);
    await this.assertGatewaysPertencemAoTenant(tenantId, [
      dto.gatewayPrioridade1, dto.gatewayPrioridade2, dto.gatewayPrioridade3, dto.gatewayPrioridade4,
    ]);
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

  // TD-A06: verificação de posse — antes, DELETE /:id não recebia o requester
  // e uma franquia apagava a cadeia de gateways de outra (DoS financeiro).
  async remove(id: string, requester: ScopedRequester): Promise<void> {
    const rule = await this.repo.findOne({ where: { id } });
    if (!rule) throw new NotFoundException('Regra de roteamento não encontrada');
    assertTenantAccess(rule.tenantId, requester);
    await this.repo.delete(id);
  }
}
