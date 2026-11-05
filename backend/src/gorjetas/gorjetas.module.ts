import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GorjetaCorrida } from './entities/gorjeta-corrida.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { GorjetasService } from './gorjetas.service';
import { GorjetasController } from './gorjetas.controller';
import { WalletsModule } from '../wallets/wallets.module';
import { NotificationsModule } from '../notifications/notifications.module';

// RN-067 — gorjeta da corrida (100% ao motorista).
@Module({
  imports: [TypeOrmModule.forFeature([GorjetaCorrida, Corrida, Passageiro, Motorista]), WalletsModule, NotificationsModule],
  controllers: [GorjetasController],
  providers: [GorjetasService],
})
export class GorjetasModule {}
