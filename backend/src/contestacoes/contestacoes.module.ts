import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContestacaoCorrida } from './entities/contestacao-corrida.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { ContestacoesService } from './contestacoes.service';
import { ContestacoesController } from './contestacoes.controller';
import { WalletsModule } from '../wallets/wallets.module';
import { NotificationsModule } from '../notifications/notifications.module';

// P1-09 / RN-068 — contestação de valor da corrida.
@Module({
  imports: [TypeOrmModule.forFeature([ContestacaoCorrida, Corrida, Passageiro]), WalletsModule, NotificationsModule],
  controllers: [ContestacoesController],
  providers: [ContestacoesService],
})
export class ContestacoesModule {}
