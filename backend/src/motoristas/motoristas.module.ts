import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Motorista } from './entities/motorista.entity';
import { DriverDocument } from './entities/driver-document.entity';
import { MotoristasService } from './motoristas.service';
import { MotoristasController } from './motoristas.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Motorista, DriverDocument])],
  controllers: [MotoristasController],
  providers: [MotoristasService],
  exports: [MotoristasService],
})
export class MotoristasModule {}
