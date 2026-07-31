import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FranchiseeRoyalty } from '../franchisees/entities/franchisee-royalty.entity';
import { FranchiseesModule } from '../franchisees/franchisees.module';
import { RoyaltiesSchedulerService } from './royalties-scheduler.service';
import { RoyaltiesProcessor } from './royalties.processor';
import { RoyaltiesController } from './royalties.controller';
import { WalletsModule } from '../wallets/wallets.module';

@Module({
  imports: [TypeOrmModule.forFeature([FranchiseeRoyalty]), FranchiseesModule, WalletsModule],
  controllers: [RoyaltiesController],
  providers: [RoyaltiesSchedulerService, RoyaltiesProcessor],
  exports: [RoyaltiesSchedulerService],
})
export class RoyaltiesModule {}
