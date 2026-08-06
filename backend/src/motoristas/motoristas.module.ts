import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Motorista } from './entities/motorista.entity';
import { DriverDocument } from './entities/driver-document.entity';
import { DriverDocumentType } from './entities/driver-document-type.entity';
import { DriverDisciplinaryAction } from './entities/driver-disciplinary-action.entity';
import { DriverServiceOption } from './entities/driver-service-option.entity';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { MotoristasService } from './motoristas.service';
import { MotoristasController } from './motoristas.controller';
import { DriverDocumentTypesService } from './driver-document-types.service';
import { DriverDocumentTypesController } from './driver-document-types.controller';
import { DriverDocumentsService } from './driver-documents.service';
import { DriverDocumentsController } from './driver-documents.controller';
import { DriverDisciplinaryService } from './driver-disciplinary.service';
import { DriverDisciplinaryController } from './driver-disciplinary.controller';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [TypeOrmModule.forFeature([Motorista, DriverDocument, DriverDocumentType, DriverDisciplinaryAction, DriverServiceOption, CustomService]), NotificationsModule],
  // Achado real via teste E2E ao vivo (não pego por nenhum spec — os testes
  // unitários chamam os controllers isolados, sem passar pelo roteador HTTP
  // de verdade): GET /motoristas/:id é uma rota de UM segmento com parâmetro,
  // e o Express casa rotas sobrepostas na ORDEM DE REGISTRO, não pela mais
  // específica. Com MotoristasController registrado primeiro, toda rota de
  // um segmento só nos sub-controllers (GET /motoristas/documentos, .../
  // tipos-documento, .../disciplina) era engolida por :id antes mesmo de
  // chegar no controller certo — 400 "uuid is expected" pra "documentos"/
  // "tipos-documento"/"disciplina" como se fossem um :id inválido. Os
  // sub-controllers (paths mais específicos) precisam vir ANTES.
  controllers: [DriverDocumentTypesController, DriverDocumentsController, DriverDisciplinaryController, MotoristasController],
  providers: [MotoristasService, DriverDocumentTypesService, DriverDocumentsService, DriverDisciplinaryService],
  exports: [MotoristasService],
})
export class MotoristasModule {}
