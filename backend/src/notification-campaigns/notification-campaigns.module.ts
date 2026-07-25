import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationCampaignsService } from './notification-campaigns.service';
import { NotificationCampaignsController } from './notification-campaigns.controller';
import { NotificationCampaignsSchedulerService } from './notification-campaigns-scheduler.service';
import { NotificationTemplate } from './entities/notification-template.entity';
import { NotificationSegment } from './entities/notification-segment.entity';
import { NotificationCampaign } from './entities/notification-campaign.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [TypeOrmModule.forFeature([NotificationTemplate, NotificationSegment, NotificationCampaign, Motorista, Passageiro]), NotificationsModule],
  controllers: [NotificationCampaignsController],
  providers: [NotificationCampaignsService, NotificationCampaignsSchedulerService],
  exports: [NotificationCampaignsService],
})
export class NotificationCampaignsModule {}
