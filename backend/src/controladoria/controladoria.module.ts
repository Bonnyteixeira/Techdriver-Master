import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ControladoriaCentroCusto } from './entities/controladoria-centro-custo.entity';
import { ControladoriaLancamento } from './entities/controladoria-lancamento.entity';
import { ControladoriaService } from './controladoria.service';
import { ControladoriaController } from './controladoria.controller';

@Module({
  imports: [TypeOrmModule.forFeature([ControladoriaCentroCusto, ControladoriaLancamento])],
  controllers: [ControladoriaController],
  providers: [ControladoriaService],
  exports: [ControladoriaService],
})
export class ControladoriaModule {}
