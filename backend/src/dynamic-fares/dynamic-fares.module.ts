import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DynamicFareRule, DynamicFareTenantConfig } from './entities/dynamic-fare-rule.entity';
import { AuditLog } from '../audit-logs/entities/audit-log.entity';
import { Geofence } from '../geofences/entities/geofence.entity';
import { DynamicFaresService } from './dynamic-fares.service';
import { DynamicFaresController } from './dynamic-fares.controller';

@Module({
  // AuditLog aqui = auditoria gravada na MESMA transação da mutação (Achado 2);
  // Geofence = escopo geográfico das regras (Achado 7) sem N+1.
  imports: [TypeOrmModule.forFeature([DynamicFareRule, DynamicFareTenantConfig, Geofence, AuditLog])],
  controllers: [DynamicFaresController],
  providers: [DynamicFaresService],
  exports: [DynamicFaresService],
})
export class DynamicFaresModule {}
