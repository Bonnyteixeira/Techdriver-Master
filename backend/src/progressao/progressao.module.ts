import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Veiculo } from '../veiculos/entities/veiculo.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  CategoriaRequisito, MotoristaCategoria, MotoristaProgresso, ProgressaoEstado, ProgressaoEvento, ProgressaoPolitica,
} from './entities/progressao.entity';
import { ProgressaoService } from './progressao.service';
import { ProgressaoMetricasService } from './progressao-metricas.service';
import { ProgressaoWorkerService } from './progressao-worker.service';
import { ProgressaoController } from './progressao.controller';

// @Global: o despacho (DispatchService) e o fechamento (CorridasService)
// consultam a progressão sem precisar importar este módulo — e sem ciclo de
// imports entre corridas ↔ progressão.
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProgressaoPolitica, CategoriaRequisito, MotoristaCategoria, MotoristaProgresso, ProgressaoEvento, ProgressaoEstado,
      Motorista, Veiculo, ServiceCategory,
    ]),
    NotificationsModule,
  ],
  controllers: [ProgressaoController],
  providers: [ProgressaoService, ProgressaoMetricasService, ProgressaoWorkerService],
  exports: [ProgressaoService],
})
export class ProgressaoModule {}
