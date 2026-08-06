import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TrackingService } from './tracking.service';
import { TrackingController } from './tracking.controller';
import { MapsService } from './maps.service';
import { Location } from './entities/location.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { SettingsModule } from '../settings/settings.module';
import { EventsModule } from '../events/events.module';
import { RideEventsModule } from '../ride-events/ride-events.module';

// Card 02 — só o repositório de Corrida é importado aqui (via
// TypeOrmModule.forFeature), nunca CorridasModule/CorridasService — evitaria
// dependência circular (CorridasModule já importa TrackingModule).
@Module({
  imports: [TypeOrmModule.forFeature([Location, Corrida]), SettingsModule, EventsModule, RideEventsModule],
  controllers: [TrackingController],
  providers: [TrackingService, MapsService],
  exports: [TrackingService, MapsService],
})
export class TrackingModule {}
