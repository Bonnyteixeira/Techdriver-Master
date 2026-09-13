import { Module } from '@nestjs/common';
import { StorageService } from './storage.service';
import { LocalBase64Provider } from './local-base64.provider';
import { S3CompatibleProvider } from './s3-compatible.provider';

// Não-global de propósito: só a Central de Comunicação usa isto neste gate
// (escopo explícito — ver Plano de Migração no relatório final pros outros
// 11 módulos que hoje gravam base64 em coluna). Importar explicitamente em
// quem precisar, em vez de poluir o provider pool global como TenantsModule/
// QueueModule (que guards/schedulers cross-cutting realmente exigem).
@Module({
  providers: [StorageService, LocalBase64Provider, S3CompatibleProvider],
  exports: [StorageService],
})
export class StorageModule {}
