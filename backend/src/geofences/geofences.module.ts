import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GeofencesService } from './geofences.service';
import { GeofenceRulesService } from './geofence-rules.service';
import { GeofencesController } from './geofences.controller';
import { Geofence } from './entities/geofence.entity';
import { CitiesModule } from '../cities/cities.module';
import { EventsModule } from '../events/events.module';

@Module({
  imports: [TypeOrmModule.forFeature([Geofence]), CitiesModule, EventsModule],
  controllers: [GeofencesController],
  providers: [GeofencesService, GeofenceRulesService],
  // GeofenceRulesService — Critério 6: consumido por CorridasService para
  // enforçar permitirEmbarque/Desembarque/InicioCorrida/FinalizacaoCorrida
  // (AuditLogsModule e ObservabilityModule já são @Global()).
  exports: [GeofencesService, GeofenceRulesService],
})
export class GeofencesModule {}
