import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Motorista } from './entities/motorista.entity';
import { DriverDocument } from './entities/driver-document.entity';
import { DriverDocumentType } from './entities/driver-document-type.entity';
import { DriverDisciplinaryAction } from './entities/driver-disciplinary-action.entity';
import { MotoristasService } from './motoristas.service';
import { MotoristasController } from './motoristas.controller';
import { DriverDocumentTypesService } from './driver-document-types.service';
import { DriverDocumentTypesController } from './driver-document-types.controller';
import { DriverDocumentsService } from './driver-documents.service';
import { DriverDocumentsController } from './driver-documents.controller';
import { DriverDisciplinaryService } from './driver-disciplinary.service';
import { DriverDisciplinaryController } from './driver-disciplinary.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Motorista, DriverDocument, DriverDocumentType, DriverDisciplinaryAction])],
  controllers: [MotoristasController, DriverDocumentTypesController, DriverDocumentsController, DriverDisciplinaryController],
  providers: [MotoristasService, DriverDocumentTypesService, DriverDocumentsService, DriverDisciplinaryService],
  exports: [MotoristasService],
})
export class MotoristasModule {}
