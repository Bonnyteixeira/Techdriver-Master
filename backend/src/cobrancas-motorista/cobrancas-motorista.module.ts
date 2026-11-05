import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DriverSubscriptionInstallment } from '../billing-plans/entities/driver-subscription-installment.entity';
import { DriverSubscription } from '../billing-plans/entities/driver-subscription.entity';
import { DriverBillingPlan } from '../billing-plans/entities/driver-billing-plan.entity';
import { DriverDailyPayment } from '../billing-plans/entities/driver-daily-payment.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { BillingPlansModule } from '../billing-plans/billing-plans.module';
import { DiariaElegibilidadeService } from '../billing-plans/diaria-elegibilidade.service';
import { PaymentsModule } from '../payments/payments.module';
import { PaymentProvidersModule } from '../payment-providers/payment-providers.module';
import { EventsModule } from '../events/events.module';
import { CobrancasMotoristaService } from './cobrancas-motorista.service';
import { CobrancasMotoristaWorkerService } from './cobrancas-motorista-worker.service';
import { CobrancasMotoristaController } from './cobrancas-motorista.controller';

// Etapa 2 — cobranças do motorista (mensalidade por parcela, diária por Pix)
// pelo Motor de Roteamento. Sem dependência de Corridas: CorridasModule e
// WebhooksModule importam este módulo para encaminhar os efeitos de pagamento
// de referência MENSALIDADE/DIARIA.
@Module({
  imports: [
    TypeOrmModule.forFeature([DriverSubscriptionInstallment, DriverSubscription, DriverBillingPlan, DriverDailyPayment, Motorista]),
    BillingPlansModule,
    PaymentsModule,
    PaymentProvidersModule,
    EventsModule,
  ],
  controllers: [CobrancasMotoristaController],
  providers: [CobrancasMotoristaService, CobrancasMotoristaWorkerService, DiariaElegibilidadeService],
  exports: [CobrancasMotoristaService],
})
export class CobrancasMotoristaModule {}
