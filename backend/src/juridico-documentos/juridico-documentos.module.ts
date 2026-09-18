import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JuridicoDocumento } from './entities/juridico-documento.entity';
import { JuridicoConfiguracao } from './entities/juridico-configuracao.entity';
import { JuridicoDocumentosService } from './juridico-documentos.service';
import { JuridicoDocumentosController } from './juridico-documentos.controller';
import { JuridicoConfiguracoesService } from './juridico-configuracoes.service';
import { JuridicoConfiguracoesController } from './juridico-configuracoes.controller';
import { JuridicoRetentionSchedulerService } from './juridico-retention.scheduler';
import { JuridicoRetentionProcessor } from './juridico-retention.processor';

@Module({
  imports: [TypeOrmModule.forFeature([JuridicoDocumento, JuridicoConfiguracao])],
  controllers: [JuridicoDocumentosController, JuridicoConfiguracoesController],
  providers: [JuridicoDocumentosService, JuridicoConfiguracoesService, JuridicoRetentionSchedulerService, JuridicoRetentionProcessor],
  exports: [JuridicoDocumentosService, JuridicoConfiguracoesService],
})
export class JuridicoDocumentosModule {}
