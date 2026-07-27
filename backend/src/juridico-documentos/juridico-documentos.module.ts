import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JuridicoDocumento } from './entities/juridico-documento.entity';
import { JuridicoDocumentosService } from './juridico-documentos.service';
import { JuridicoDocumentosController } from './juridico-documentos.controller';

@Module({
  imports: [TypeOrmModule.forFeature([JuridicoDocumento])],
  controllers: [JuridicoDocumentosController],
  providers: [JuridicoDocumentosService],
  exports: [JuridicoDocumentosService],
})
export class JuridicoDocumentosModule {}
