import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { I18nService } from './i18n.service';
import { I18nController } from './i18n.controller';
import { TenantLocale } from './entities/tenant-locale.entity';

@Module({
  imports: [TypeOrmModule.forFeature([TenantLocale])],
  controllers: [I18nController],
  providers: [I18nService],
  exports: [I18nService],
})
export class I18nModule {}
