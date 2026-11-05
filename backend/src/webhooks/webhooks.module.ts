import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';
import { Payment } from '../payments/entities/payment.entity';
import { Setting } from '../settings/entities/setting.entity';
import { WebhookEvent } from './entities/webhook-event.entity';
import { PaymentProvidersModule } from '../payment-providers/payment-providers.module';
import { PaymentsModule } from '../payments/payments.module';
import { WalletsModule } from '../wallets/wallets.module';
import { CorridasModule } from '../corridas/corridas.module';
import { WithdrawalsModule } from '../withdrawals/withdrawals.module';
import { CobrancasMotoristaModule } from '../cobrancas-motorista/cobrancas-motorista.module';

@Module({
  imports: [TypeOrmModule.forFeature([Payment, Setting, WebhookEvent]), PaymentProvidersModule, PaymentsModule, WalletsModule, CorridasModule, WithdrawalsModule, CobrancasMotoristaModule],
  controllers: [WebhooksController],
  providers: [WebhooksService],
})
export class WebhooksModule {}
