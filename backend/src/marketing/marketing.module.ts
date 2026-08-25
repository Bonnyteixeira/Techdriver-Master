import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MarketingCampaign } from './entities/campaign.entity';
import { MarketingCashback } from './entities/cashback.entity';
import { MarketingLoyaltyProgram } from './entities/loyalty-program.entity';
import { MarketingReferralProgram } from './entities/referral-program.entity';
import { MarketingAutoPromotion } from './entities/auto-promotion.entity';
import { MarketingDriverBonus } from './entities/driver-bonus.entity';
import { MarketingSegment } from './entities/segment.entity';
import { MarketingCalendarEvent } from './entities/calendar-event.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { MarketingService } from './marketing.service';
import { MarketingController } from './marketing.controller';
import { WalletsModule } from '../wallets/wallets.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MarketingCampaign, MarketingCashback, MarketingLoyaltyProgram, MarketingReferralProgram,
      MarketingAutoPromotion, MarketingDriverBonus, MarketingSegment, MarketingCalendarEvent, Passageiro,
    ]),
    WalletsModule,
    NotificationsModule,
  ],
  controllers: [MarketingController],
  providers: [MarketingService],
  exports: [MarketingService],
})
export class MarketingModule {}
