import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiService } from './ai.service';
import { AiController } from './ai.controller';
import { AiLog } from './entities/ai-log.entity';
import { FraudDetectionService } from './fraud-detection.service';
import { DynamicPricingService } from './dynamic-pricing.service';
import { AnalyticsModule } from '../analytics/analytics.module';

@Module({
  // Gate 11.5 (FASE 4): /ai/insights lê os agregados históricos do Rollup Engine
  // (analytics_rollup_diario), não mais varrendo `corridas`/`payments`.
  imports: [TypeOrmModule.forFeature([AiLog]), AnalyticsModule],
  controllers: [AiController],
  providers: [AiService, FraudDetectionService, DynamicPricingService],
  exports: [AiService, FraudDetectionService, DynamicPricingService],
})
export class AiModule {}
