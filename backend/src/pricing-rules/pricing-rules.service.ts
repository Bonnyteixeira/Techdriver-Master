import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PricingRule } from './entities/pricing-rule.entity';

@Injectable()
export class PricingRulesService {
  constructor(
    @InjectRepository(PricingRule)
    private readonly repo: Repository<PricingRule>,
  ) {}

  async findActive(tenantId: string): Promise<PricingRule | null> {
    return this.repo.findOne({ where: { tenantId, active: true } });
  }

  /**
   * Calcula o valor da corrida com base na regra ativa do tenant.
   * Retorna null se nenhuma regra estiver configurada (fallback para valor do cliente).
   * RN-MON-002: cada tenant configura sua própria estratégia.
   */
  async calculateFare(
    tenantId: string,
    distanciaKm: number,
    duracaoMinutos: number,
  ): Promise<number | null> {
    const rule = await this.findActive(tenantId);
    if (!rule) return null;

    const fare =
      Number(rule.baseFare) +
      distanciaKm * Number(rule.pricePerKm) +
      duracaoMinutos * Number(rule.pricePerMinute);

    return +Math.max(fare, Number(rule.minimumFare)).toFixed(2);
  }

  async upsert(tenantId: string, dto: Partial<PricingRule>): Promise<PricingRule> {
    const existing = await this.findActive(tenantId);
    if (existing) {
      await this.repo.update(existing.id, dto);
      return this.repo.findOne({ where: { id: existing.id } });
    }
    return this.repo.save(this.repo.create({ ...dto, tenantId, active: true }));
  }
}
