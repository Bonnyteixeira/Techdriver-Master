import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminCargo } from './entities/admin-cargo.entity';
import { AdminCargosService } from './admin-cargos.service';
import { AdminCargosController } from './admin-cargos.controller';

@Module({
  imports: [TypeOrmModule.forFeature([AdminCargo])],
  controllers: [AdminCargosController],
  providers: [AdminCargosService],
  exports: [AdminCargosService],
})
export class AdminCargosModule {}
