import { Global, Logger, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PhoneVerificationService } from './phone-verification.service';
import { PhoneVerificationController } from './phone-verification.controller';
import { OtpCanalService } from './canal/otp-canal.service';
import { SettingsModule } from '../settings/settings.module';
import { SettingsService } from '../settings/settings.service';
import { IntegrationsModule } from '../integrations/integrations.module';
import { IntegrationsService } from '../integrations/integrations.service';

// RN-038 — @Global: os cadastros (passageiro/motorista) consomem a
// verificação dentro da própria transação.
@Global()
@Module({
  imports: [JwtModule.register({}), SettingsModule, IntegrationsModule],
  controllers: [PhoneVerificationController],
  providers: [
    PhoneVerificationService,
    {
      provide: OtpCanalService,
      inject: [SettingsService, IntegrationsService],
      useFactory: (settings: SettingsService, integrations: IntegrationsService) => {
        const canais = new OtpCanalService(settings, integrations, process.env);
        const logger = new Logger('PhoneVerificationModule');
        if (canais.modo === 'whatsapp') {
          logger.log('OTP do cadastro por WhatsApp (integração da franquia → da Matriz, D4 revisada)');
        } else if (!process.env.SMS_PROVIDER && process.env.NODE_ENV === 'production') {
          logger.warn('OTP_CHANNEL=sms sem provedor de SMS — o OTP do cadastro responde 503');
        }
        return canais;
      },
    },
  ],
  exports: [PhoneVerificationService],
})
export class PhoneVerificationModule {}
