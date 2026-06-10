import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiLog, AiAnalysisType } from './entities/ai-log.entity';
import { FraudDetectionService, RiskContext, RiskAssessment } from './fraud-detection.service';
import { DynamicPricingService, DemandContext, PricingMultiplier } from './dynamic-pricing.service';

@Injectable()
export class AiService {
  constructor(
    @InjectRepository(AiLog)
    private readonly logRepo: Repository<AiLog>,
    private readonly fraudService: FraudDetectionService,
    private readonly pricingService: DynamicPricingService,
  ) {}

  // RN-IA-001: toda ação automatizada gera log obrigatório.
  private async persist(
    tenantId: string,
    analysisType: AiAnalysisType,
    entityType: string,
    entityId: string,
    result: Record<string, unknown>,
  ): Promise<void> {
    await this.logRepo.save(
      this.logRepo.create({ tenantId, analysisType, entityType, entityId, result }),
    );
  }

  async assessRisk(ctx: RiskContext): Promise<RiskAssessment> {
    const assessment = this.fraudService.assessRisk(ctx);

    // Fire-and-forget — não bloqueia a resposta (RN-IA-001)
    void this.persist(
      ctx.tenantId,
      AiAnalysisType.FRAUD_RISK,
      ctx.entityType,
      ctx.entityId,
      assessment as unknown as Record<string, unknown>,
    );

    return assessment;
  }

  async getDynamicMultiplier(ctx: DemandContext): Promise<PricingMultiplier> {
    const result = this.pricingService.calculateMultiplier(ctx);

    void this.persist(
      ctx.tenantId,
      AiAnalysisType.DYNAMIC_PRICING,
      'city',
      ctx.cityId ?? 'global',
      result as unknown as Record<string, unknown>,
    );

    return result;
  }

  async getLogs(tenantId: string, page = 1, limit = 20) {
    const [data, total] = await this.logRepo.findAndCount({
      where: { tenantId },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }
}
