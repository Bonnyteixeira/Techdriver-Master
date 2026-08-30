import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Corrida } from '../corridas/entities/corrida.entity';
import { DashboardService } from './dashboard.service';
import { DashboardCacheService } from './dashboard-cache.service';
import { DashboardController } from './dashboard.controller';
import { MotoristasModule } from '../motoristas/motoristas.module';
import { PassageirosModule } from '../passageiros/passageiros.module';
import { TrackingModule } from '../tracking/tracking.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Corrida]),
    MotoristasModule,
    PassageirosModule,
    TrackingModule,
  ],
  controllers: [DashboardController],
  providers: [DashboardService, DashboardCacheService],
})
export class DashboardModule {}
