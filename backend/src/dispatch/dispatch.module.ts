import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { BUSCA_PROXIMIDADE, BuscaProximidadeSelecionada } from './busca-proximidade';
import { DispatchService } from './dispatch.service';
import { DispatchController } from './dispatch.controller';
import { DispatchSettings } from './entities/dispatch-settings.entity';
import { DispatchCategoryRule } from './entities/dispatch-category-rule.entity';
import { DispatchModel } from './entities/dispatch-model.entity';
import { ServiceCategoriesModule } from '../service-categories/service-categories.module';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { DriverServiceOption } from '../motoristas/entities/driver-service-option.entity';
import { DriverDocument } from '../motoristas/entities/driver-document.entity';
import { DriverDocumentType } from '../motoristas/entities/driver-document-type.entity';
import { Veiculo } from '../veiculos/entities/veiculo.entity';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { TrackingModule } from '../tracking/tracking.module';
import { DiariaElegibilidadeService } from '../billing-plans/diaria-elegibilidade.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([DispatchSettings, DispatchCategoryRule, DispatchModel, Motorista, Veiculo, DriverServiceOption, DriverDocumentType, DriverDocument, CustomService]),
    ServiceCategoriesModule,
    TrackingModule,
  ],
  controllers: [DispatchController],
  providers: [
    DispatchService,
    // DIA-02 — diária paga como requisito de elegibilidade.
    DiariaElegibilidadeService,
    // D9 — filtro de proximidade no Postgres (PostGIS ou fallback cube+earthdistance, B-06).
    {
      provide: BUSCA_PROXIMIDADE,
      inject: [DataSource],
      useFactory: (ds: DataSource) => new BuscaProximidadeSelecionada(ds, process.env.DESPACHO_BUSCA_PROXIMIDADE),
    },
  ],
  exports: [DispatchService],
})
export class DispatchModule {}
