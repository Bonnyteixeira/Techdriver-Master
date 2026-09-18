import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ControladoriaCentroCusto } from './entities/controladoria-centro-custo.entity';
import { ControladoriaLancamento } from './entities/controladoria-lancamento.entity';
import { ControladoriaPeriodo } from './entities/controladoria-periodo.entity';
import { ControladoriaSnapshot } from './entities/controladoria-snapshot.entity';
import { Setting } from '../settings/entities/setting.entity';
import { ControladoriaService } from './controladoria.service';
import { ControladoriaAggregationService } from './controladoria-aggregation.service';
import { ControladoriaSnapshotService } from './controladoria-snapshot.service';
import { ControladoriaController } from './controladoria.controller';

@Module({
  imports: [TypeOrmModule.forFeature([ControladoriaCentroCusto, ControladoriaLancamento, ControladoriaPeriodo, ControladoriaSnapshot, Setting])],
  controllers: [ControladoriaController],
  providers: [ControladoriaService, ControladoriaAggregationService, ControladoriaSnapshotService],
  exports: [ControladoriaService, ControladoriaAggregationService, ControladoriaSnapshotService],
})
export class ControladoriaModule {}
