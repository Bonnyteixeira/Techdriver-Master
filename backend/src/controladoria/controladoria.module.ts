import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ControladoriaCentroCusto } from './entities/controladoria-centro-custo.entity';
import { ControladoriaLancamento } from './entities/controladoria-lancamento.entity';
import { ControladoriaPeriodo } from './entities/controladoria-periodo.entity';
import { Setting } from '../settings/entities/setting.entity';
import { ControladoriaService } from './controladoria.service';
import { ControladoriaAggregationService } from './controladoria-aggregation.service';
import { ControladoriaController } from './controladoria.controller';

@Module({
  imports: [TypeOrmModule.forFeature([ControladoriaCentroCusto, ControladoriaLancamento, ControladoriaPeriodo, Setting])],
  controllers: [ControladoriaController],
  providers: [ControladoriaService, ControladoriaAggregationService],
  exports: [ControladoriaService, ControladoriaAggregationService],
})
export class ControladoriaModule {}
