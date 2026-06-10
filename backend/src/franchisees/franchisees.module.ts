import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FranchiseesService } from './franchisees.service';
import { FranchiseesController } from './franchisees.controller';
import { FranchiseeRoyalty } from './entities/franchisee-royalty.entity';

@Module({
  imports: [TypeOrmModule.forFeature([FranchiseeRoyalty])],
  controllers: [FranchiseesController],
  providers: [FranchiseesService],
  exports: [FranchiseesService],
})
export class FranchiseesModule {}
