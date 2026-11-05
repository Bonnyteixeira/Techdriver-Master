import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SupportTicket } from './entities/support-ticket.entity';
import { TicketMessage } from './entities/ticket-message.entity';
import { ComplaintCategory } from './entities/complaint-category.entity';
import { LostItemCategory } from './entities/lost-item-category.entity';
import { SupportSlaConfig } from './entities/support-sla-config.entity';
import { SupportTeamMember } from './entities/support-team-member.entity';
import { SupportKnowledgeArticle } from './entities/support-knowledge-article.entity';
import { SupportFaqItem } from './entities/support-faq-item.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { HrEmployee } from '../hr/entities/hr-employee.entity';
import { SupportService } from './support.service';
import { SupportOpsService } from './support-ops.service';
import { SupportController } from './support.controller';
import { SupportOpsController } from './support-ops.controller';
import { SupportDriverController } from './support-driver.controller';
import { SupportPassengerController } from './support-passenger.controller';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupportTicket, TicketMessage, ComplaintCategory, LostItemCategory,
      SupportSlaConfig, SupportTeamMember, SupportKnowledgeArticle, SupportFaqItem,
      Motorista, Passageiro, Corrida, HrEmployee,
    ]),
    NotificationsModule,
    SettingsModule,
  ],
  controllers: [SupportController, SupportOpsController, SupportDriverController, SupportPassengerController],
  providers: [SupportService, SupportOpsService],
  exports: [SupportService, SupportOpsService],
})
export class SupportModule {}
