import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';
import { Payment } from '../payments/entities/payment.entity';
import { Setting } from '../settings/entities/setting.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Payment, Setting])],
  controllers: [WebhooksController],
  providers: [WebhooksService],
})
export class WebhooksModule {}
