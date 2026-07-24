import { Global, Module } from '@nestjs/common';
import { TenantsModule } from '../tenants/tenants.module';
import { UsersModule } from '../users/users.module';
import { ModuleAccessGuard } from './guards/module-access.guard';

// Global para que qualquer controller possa usar `@UseGuards(ModuleAccessGuard)` +
// `@RequireModule('id')` sem precisar importar TenantsModule/UsersModule em todo lugar.
@Global()
@Module({
  imports: [TenantsModule, UsersModule],
  providers: [ModuleAccessGuard],
  exports: [ModuleAccessGuard],
})
export class AccessControlModule {}
