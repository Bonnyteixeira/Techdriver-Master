import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BrandingService } from './branding.service';
import { BrandingController } from './branding.controller';
import { Tenant } from '../tenants/entities/tenant.entity';
import { User } from '../users/entities/user.entity';
import { BrandAsset } from './entities/brand-asset.entity';
import { StorageModule } from '../storage/storage.module';

@Module({
  // User: só o nome de quem alterou, no histórico da marca.
  imports: [TypeOrmModule.forFeature([Tenant, BrandAsset, User]), StorageModule],
  controllers: [BrandingController],
  providers: [BrandingService],
  exports: [BrandingService],
})
export class BrandingModule {}
