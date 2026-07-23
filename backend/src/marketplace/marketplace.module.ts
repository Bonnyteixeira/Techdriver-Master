import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MarketplaceService } from './marketplace.service';
import { MarketplaceController } from './marketplace.controller';
import { MarketplacePartner } from './entities/marketplace-partner.entity';
import { MarketplaceCatalogService } from './marketplace-catalog.service';
import { MarketplaceCatalogController } from './marketplace-catalog.controller';
import { MarketplaceProduct } from './entities/marketplace-product.entity';
import { MarketplaceServiceItem } from './entities/marketplace-service.entity';
import { MarketplaceBenefit } from './entities/marketplace-benefit.entity';
import { MarketplaceAgreement } from './entities/marketplace-agreement.entity';
import { MarketplaceInsurance } from './entities/marketplace-insurance.entity';
import { MarketplaceCourse } from './entities/marketplace-course.entity';
import { MarketplaceSubscription } from './entities/marketplace-subscription.entity';
import { MarketplaceOffer } from './entities/marketplace-offer.entity';
import { MarketplaceOrder } from './entities/marketplace-order.entity';
import { MarketplaceCommission } from './entities/marketplace-commission.entity';

@Module({
  imports: [TypeOrmModule.forFeature([
    MarketplacePartner, MarketplaceProduct, MarketplaceServiceItem, MarketplaceBenefit, MarketplaceAgreement,
    MarketplaceInsurance, MarketplaceCourse, MarketplaceSubscription, MarketplaceOffer, MarketplaceOrder, MarketplaceCommission,
  ])],
  controllers: [MarketplaceController, MarketplaceCatalogController],
  providers: [MarketplaceService, MarketplaceCatalogService],
  exports: [MarketplaceService, MarketplaceCatalogService],
})
export class MarketplaceModule {}
