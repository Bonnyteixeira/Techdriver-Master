import { Global, Logger, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PhoneVerificationService } from './phone-verification.service';
import { PhoneVerificationController } from './phone-verification.controller';
import { SMS_PROVIDER, resolverSmsProvider } from './sms/sms-provider';

// RN-038 — @Global: os cadastros (passageiro/motorista) consomem a
// verificação dentro da própria transação.
@Global()
@Module({
  imports: [JwtModule.register({})],
  controllers: [PhoneVerificationController],
  providers: [
    PhoneVerificationService,
    {
      provide: SMS_PROVIDER,
      useFactory: () => {
        const provider = resolverSmsProvider(process.env);
        const logger = new Logger('PhoneVerificationModule');
        if (!provider) logger.warn('Nenhum provedor de SMS configurado — o OTP do cadastro responde 503 (B-03)');
        else if (provider.nome === 'log' && process.env.NODE_ENV === 'production') {
          logger.warn('SMS_PROVIDER=log em NODE_ENV=production: nenhum SMS é enviado (só para ambiente local)');
        }
        return provider;
      },
    },
  ],
  exports: [PhoneVerificationService],
})
export class PhoneVerificationModule {}
