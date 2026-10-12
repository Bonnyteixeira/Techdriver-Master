import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventsGateway } from './events.gateway';
import { Corrida } from '../corridas/entities/corrida.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { WsRateLimiterService } from '../common/websocket/ws-rate-limiter.service';
import { CadastroPessoasSubscriber } from './cadastro-pessoas.subscriber';

@Module({
  imports: [
    // TD-M12: só os repositórios (forFeature) — sem importar os módulos de
    // domínio, então não há ciclo com CorridasModule/MotoristasModule.
    TypeOrmModule.forFeature([Corrida, Motorista, Passageiro]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (cfg: ConfigService) => ({
        secret: cfg.get('JWT_SECRET'),
        signOptions: { expiresIn: cfg.get('JWT_EXPIRES_IN', '15m') },
      }),
      inject: [ConfigService],
    }),
  ],
  // CadastroPessoasSubscriber: avisa as listagens do painel sobre novos
  // motoristas/passageiros (todos os caminhos de cadastro), após o commit.
  providers: [EventsGateway, WsRateLimiterService, CadastroPessoasSubscriber],
  exports: [EventsGateway],
})
export class EventsModule {}
