import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SecurityOccurrence } from './entities/security-occurrence.entity';
import { SecurityIncident } from './entities/security-incident.entity';
import { SecurityRiskOverlay } from './entities/security-risk-overlay.entity';
import { SecurityFraud } from './entities/security-fraud.entity';
import { SecurityBlock } from './entities/security-block.entity';
import { SecurityPanicEvent } from './entities/security-panic-event.entity';
import { SecurityRiskArea } from './entities/security-risk-area.entity';
import { SecurityRule } from './entities/security-rule.entity';
import { SecurityService } from './security.service';
import { SecurityController } from './security.controller';

@Module({
  imports: [TypeOrmModule.forFeature([
    SecurityOccurrence, SecurityIncident, SecurityRiskOverlay, SecurityFraud,
    SecurityBlock, SecurityPanicEvent, SecurityRiskArea, SecurityRule,
  ])],
  controllers: [SecurityController],
  providers: [SecurityService],
  exports: [SecurityService],
})
export class SecurityModule {}
