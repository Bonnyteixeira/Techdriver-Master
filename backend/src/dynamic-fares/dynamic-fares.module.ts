import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DynamicFareRule } from './entities/dynamic-fare-rule.entity';
import { DynamicFaresService } from './dynamic-fares.service';
import { DynamicFaresController } from './dynamic-fares.controller';

@Module({
  imports: [TypeOrmModule.forFeature([DynamicFareRule])],
  controllers: [DynamicFaresController],
  providers: [DynamicFaresService],
  exports: [DynamicFaresService],
})
export class DynamicFaresModule {}
