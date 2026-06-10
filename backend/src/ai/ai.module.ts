import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiService } from './ai.service';
import { AiController } from './ai.controller';
import { AiLog } from './entities/ai-log.entity';
import { FraudDetectionService } from './fraud-detection.service';
import { DynamicPricingService } from './dynamic-pricing.service';

@Module({
  imports: [TypeOrmModule.forFeature([AiLog])],
  controllers: [AiController],
  providers: [AiService, FraudDetectionService, DynamicPricingService],
  exports: [AiService, FraudDetectionService, DynamicPricingService],
})
export class AiModule {}
