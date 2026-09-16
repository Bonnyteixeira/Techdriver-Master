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
import { MarketingDriverBonusReward } from './entities/driver-bonus-reward.entity';
import { MarketingLoyaltyRedemption } from './entities/loyalty-redemption.entity';
import { MarketingAutoPromotionDispatch } from './entities/auto-promotion-dispatch.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { DriverOnlineSession } from '../motoristas/entities/driver-online-session.entity';
import { MarketingService } from './marketing.service';
import { MarketingController } from './marketing.controller';
import { WalletsModule } from '../wallets/wallets.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AutoPromotionsSchedulerService } from './auto-promotions-scheduler.service';
import { AutoPromotionsProcessor } from './auto-promotions.processor';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MarketingCampaign, MarketingCashback, MarketingLoyaltyProgram, MarketingReferralProgram,
      MarketingAutoPromotion, MarketingDriverBonus, MarketingSegment, MarketingCalendarEvent,
      MarketingDriverBonusReward, MarketingLoyaltyRedemption, MarketingAutoPromotionDispatch,
      Passageiro, Motorista, DriverOnlineSession,
    ]),
    WalletsModule,
    NotificationsModule,
  ],
  controllers: [MarketingController],
  providers: [MarketingService, AutoPromotionsSchedulerService, AutoPromotionsProcessor],
  exports: [MarketingService],
})
export class MarketingModule {}
