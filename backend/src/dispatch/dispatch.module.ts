import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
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

@Module({
  imports: [
    TypeOrmModule.forFeature([DispatchSettings, DispatchCategoryRule, DispatchModel, Motorista, Veiculo, DriverServiceOption, DriverDocumentType, DriverDocument, CustomService]),
    ServiceCategoriesModule,
    TrackingModule,
  ],
  controllers: [DispatchController],
  providers: [DispatchService],
  exports: [DispatchService],
})
export class DispatchModule {}
