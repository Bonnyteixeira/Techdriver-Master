import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SupportTicket } from './entities/support-ticket.entity';
import { TicketMessage } from './entities/ticket-message.entity';
import { ComplaintCategory } from './entities/complaint-category.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { SupportService } from './support.service';
import { SupportController } from './support.controller';
import { SupportDriverController } from './support-driver.controller';
import { SupportPassengerController } from './support-passenger.controller';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [TypeOrmModule.forFeature([SupportTicket, TicketMessage, ComplaintCategory, Motorista, Passageiro]), NotificationsModule],
  controllers: [SupportController, SupportDriverController, SupportPassengerController],
  providers: [SupportService],
  exports: [SupportService],
})
export class SupportModule {}
