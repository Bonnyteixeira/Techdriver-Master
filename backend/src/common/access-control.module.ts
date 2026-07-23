import { Global, Module } from '@nestjs/common';
import { TenantsModule } from '../tenants/tenants.module';
import { ModuleAccessGuard } from './guards/module-access.guard';

// Global para que qualquer controller possa usar `@UseGuards(ModuleAccessGuard)` +
// `@RequireModule('id')` sem precisar importar TenantsModule em todo lugar.
@Global()
@Module({
  imports: [TenantsModule],
  providers: [ModuleAccessGuard],
  exports: [ModuleAccessGuard],
})
export class AccessControlModule {}
