import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PassengerPixKey } from '../security/entities/passenger-pix-key.entity';
import { PassengerCardToken } from '../security/entities/passenger-card-token.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { TenantPaymentProvider } from '../payment-providers/entities/tenant-payment-provider.entity';
import { PaymentProvidersModule } from '../payment-providers/payment-providers.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { SiemModule } from '../siem/siem.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PassengerPaymentMethodsService } from './passenger-payment-methods.service';
import { PassengerPaymentMethodsController } from './passenger-payment-methods.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([PassengerPixKey, PassengerCardToken, Passageiro, TenantPaymentProvider]),
    PaymentProvidersModule,
    AuditLogsModule,
    SiemModule,
    NotificationsModule,
  ],
  controllers: [PassengerPaymentMethodsController],
  providers: [PassengerPaymentMethodsService],
})
export class PassengerPaymentMethodsModule {}
