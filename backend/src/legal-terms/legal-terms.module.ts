import { Global, Module } from '@nestjs/common';
import { LegalTermsService } from './legal-terms.service';
import { LegalTermsController, LegalTermsPublicController } from './legal-terms.controller';

// RN-040 — @Global: os cadastros (passageiro/motorista) validam e gravam o
// aceite das versões vigentes. Lê via DataSource (entidades globais).
@Global()
@Module({
  controllers: [LegalTermsPublicController, LegalTermsController],
  providers: [LegalTermsService],
  exports: [LegalTermsService],
})
export class LegalTermsModule {}
