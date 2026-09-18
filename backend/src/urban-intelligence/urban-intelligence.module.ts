import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StrategicPoint } from './entities/strategic-point.entity';
import { UrbanEvent } from './entities/urban-event.entity';
import { CriticalRoute } from './entities/critical-route.entity';
import { UrbanIntelligenceService } from './urban-intelligence.service';
import { UrbanIntelligenceController } from './urban-intelligence.controller';
import { WeatherService } from './weather.service';
import { CitiesModule } from '../cities/cities.module';
import { GeofencesModule } from '../geofences/geofences.module';
import { HeatmapModule } from '../heatmap/heatmap.module';
import { TrackingModule } from '../tracking/tracking.module';
import { AiModule } from '../ai/ai.module';
import { SettingsModule } from '../settings/settings.module';
import { EventsModule } from '../events/events.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([StrategicPoint, UrbanEvent, CriticalRoute]),
    CitiesModule,
    GeofencesModule,
    HeatmapModule,
    TrackingModule,
    AiModule,
    SettingsModule,
    EventsModule,
  ],
  controllers: [UrbanIntelligenceController],
  providers: [UrbanIntelligenceService, WeatherService],
  exports: [UrbanIntelligenceService, WeatherService],
})
export class UrbanIntelligenceModule {}
