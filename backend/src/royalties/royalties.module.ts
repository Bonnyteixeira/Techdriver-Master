import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FranchiseeRoyalty } from '../franchisees/entities/franchisee-royalty.entity';
import { FranchiseesModule } from '../franchisees/franchisees.module';
import { RoyaltiesSchedulerService } from './royalties-scheduler.service';
import { RoyaltiesController } from './royalties.controller';

@Module({
  imports: [TypeOrmModule.forFeature([FranchiseeRoyalty]), FranchiseesModule],
  controllers: [RoyaltiesController],
  providers: [RoyaltiesSchedulerService],
  exports: [RoyaltiesSchedulerService],
})
export class RoyaltiesModule {}
