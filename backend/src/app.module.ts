import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { TenantsModule } from './tenants/tenants.module';
import { MotoristasModule } from './motoristas/motoristas.module';
import { PassageirosModule } from './passageiros/passageiros.module';
import { VeiculosModule } from './veiculos/veiculos.module';
import { CorridasModule } from './corridas/corridas.module';
import { CitiesModule } from './cities/cities.module';
import { RatingsModule } from './ratings/ratings.module';
import { WalletsModule } from './wallets/wallets.module';
import { PaymentsModule } from './payments/payments.module';
import { TrackingModule } from './tracking/tracking.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AdminModule } from './admin/admin.module';
import { MasterModule } from './master/master.module';
import { EventsModule } from './events/events.module';
import { CuponsModule } from './cupons/cupons.module';
import { SettingsModule } from './settings/settings.module';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { LgpdModule } from './lgpd/lgpd.module';
import { PricingRulesModule } from './pricing-rules/pricing-rules.module';
import { BillingPlansModule } from './billing-plans/billing-plans.module';
import { EmailModule } from './email/email.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (cfg: ConfigService) => ({
        type: 'postgres',
        host: cfg.get('DB_HOST', 'localhost'),
        port: cfg.get<number>('DB_PORT', 5432),
        username: cfg.get('DB_USERNAME', 'techdriver'),
        password: cfg.get('DB_PASSWORD', 'techdriver_password'),
        database: cfg.get('DB_NAME', 'techdriver_db'),
        entities: [__dirname + '/**/*.entity{.ts,.js}'],
        migrations: [__dirname + '/database/migrations/*{.ts,.js}'],
        synchronize: cfg.get('NODE_ENV') === 'development',
        logging: cfg.get('NODE_ENV') === 'development',
        ssl: cfg.get('NODE_ENV') === 'production' ? { rejectUnauthorized: false } : false,
        retryAttempts: 5,
        retryDelay: 3000,
      }),
      inject: [ConfigService],
    }),

    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),

    // Infraestrutura global
    EmailModule,
    AuditLogsModule,
    LgpdModule,

    // Health
    HealthModule,

    // Core
    AuthModule,
    UsersModule,
    TenantsModule,

    // Operacional
    MotoristasModule,
    PassageirosModule,
    VeiculosModule,
    CorridasModule,

    // Novos módulos
    CitiesModule,
    RatingsModule,
    WalletsModule,
    PaymentsModule,
    TrackingModule,
    NotificationsModule,

    // Painéis agregadores
    AdminModule,
    MasterModule,

    // Tempo real
    EventsModule,

    // Comercial
    CuponsModule,

    // Configurações por tenant
    SettingsModule,

    // Entidades de negócio (sem endpoints próprios — schema management)
    PricingRulesModule,
    BillingPlansModule,
  ],
})
export class AppModule {}
