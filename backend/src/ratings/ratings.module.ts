import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RatingsService } from './ratings.service';
import { RatingsController } from './ratings.controller';
import { Rating } from './entities/rating.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Rating, Corrida, Motorista, Passageiro])],
  controllers: [RatingsController],
  providers: [RatingsService],
  exports: [RatingsService],
})
export class RatingsModule {}
