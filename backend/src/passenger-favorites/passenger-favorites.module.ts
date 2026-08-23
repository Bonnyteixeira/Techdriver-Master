import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PassengerFavoritePlace } from '../security/entities/passenger-favorite-place.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { PassengerFavoritesService } from './passenger-favorites.service';
import { PassengerFavoritesController } from './passenger-favorites.controller';

@Module({
  imports: [TypeOrmModule.forFeature([PassengerFavoritePlace, Passageiro])],
  controllers: [PassengerFavoritesController],
  providers: [PassengerFavoritesService],
})
export class PassengerFavoritesModule {}
