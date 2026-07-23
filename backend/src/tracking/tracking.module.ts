import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TrackingService } from './tracking.service';
import { TrackingController } from './tracking.controller';
import { MapsService } from './maps.service';
import { Location } from './entities/location.entity';
import { SettingsModule } from '../settings/settings.module';

@Module({
  imports: [TypeOrmModule.forFeature([Location]), SettingsModule],
  controllers: [TrackingController],
  providers: [TrackingService, MapsService],
  exports: [TrackingService, MapsService],
})
export class TrackingModule {}
