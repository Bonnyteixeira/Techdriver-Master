import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Corrida } from '../corridas/entities/corrida.entity';
import { DashboardService } from './dashboard.service';
import { DashboardController } from './dashboard.controller';
import { MotoristasModule } from '../motoristas/motoristas.module';
import { PassageirosModule } from '../passageiros/passageiros.module';
import { CitiesModule } from '../cities/cities.module';
import { CorridasModule } from '../corridas/corridas.module';
import { TrackingModule } from '../tracking/tracking.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Corrida]),
    MotoristasModule,
    PassageirosModule,
    CitiesModule,
    CorridasModule,
    TrackingModule,
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
