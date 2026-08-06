import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RideEvent } from './entities/ride-event.entity';
import { RideEventsService } from './ride-events.service';
import { EventsModule } from '../events/events.module';

@Module({
  imports: [TypeOrmModule.forFeature([RideEvent]), EventsModule],
  providers: [RideEventsService],
  exports: [RideEventsService],
})
export class RideEventsModule {}
