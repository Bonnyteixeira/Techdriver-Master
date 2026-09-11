import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MessagingService } from './messaging.service';
import { MessagingController } from './messaging.controller';
import { MessagingGateway } from './messaging.gateway';
import { Conversation } from './entities/conversation.entity';
import { ConversationMember } from './entities/conversation-member.entity';
import { Message } from './entities/message.entity';
import { Comunicado } from './entities/comunicado.entity';
import { ConfiguracaoCentralComunicacao } from './entities/configuracao-central-comunicacao.entity';
import { ComunicadosService } from './comunicados.service';
import { ComunicadosController } from './comunicados.controller';
import { WsRateLimiterService } from '../common/websocket/ws-rate-limiter.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Conversation, ConversationMember, Message, Comunicado, ConfiguracaoCentralComunicacao]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (cfg: ConfigService) => ({ secret: cfg.get('JWT_SECRET') }),
      inject: [ConfigService],
    }),
  ],
  controllers: [MessagingController, ComunicadosController],
  providers: [MessagingService, MessagingGateway, ComunicadosService, WsRateLimiterService],
  exports: [MessagingService, MessagingGateway],
})
export class MessagingModule {}
