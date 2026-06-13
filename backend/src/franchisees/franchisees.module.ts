import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FranchiseesService } from './franchisees.service';
import { FranchiseesController } from './franchisees.controller';
import { FranchiseeRoyalty } from './entities/franchisee-royalty.entity';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';

@Module({
  imports: [TypeOrmModule.forFeature([FranchiseeRoyalty]), AuditLogsModule],
  controllers: [FranchiseesController],
  providers: [FranchiseesService],
  exports: [FranchiseesService],
})
export class FranchiseesModule {}
