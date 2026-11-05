import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TrackingService } from './tracking.service';
import { TrackingController } from './tracking.controller';
import { MapsService } from './maps.service';
import { Location } from './entities/location.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { SettingsModule } from '../settings/settings.module';
import { EventsModule } from '../events/events.module';
import { RideEventsModule } from '../ride-events/ride-events.module';
import { GeofencesModule } from '../geofences/geofences.module';

// Card 02 — só o repositório de Corrida é importado aqui (via
// TypeOrmModule.forFeature), nunca CorridasModule/CorridasService — evitaria
// dependência circular (CorridasModule já importa TrackingModule).
@Module({
  // Hardening M-08: só o repositório de Motorista é importado (forFeature),
  // pra resolver o motorista pelo JWT em POST /tracking/location — nunca
  // MotoristasModule/Service (evita ciclo de módulos).
  imports: [TypeOrmModule.forFeature([Location, Corrida, Motorista]), SettingsModule, EventsModule, RideEventsModule, GeofencesModule],
  controllers: [TrackingController],
  providers: [TrackingService, MapsService],
  exports: [TrackingService, MapsService],
})
export class TrackingModule {}
