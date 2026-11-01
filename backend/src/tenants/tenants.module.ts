import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TenantsService } from './tenants.service';
import { TenantsController } from './tenants.controller';
import { TenantReadinessService } from './tenant-readiness.service';
import { Tenant } from './entities/tenant.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { SiemModule } from '../siem/siem.module';

// Global: ModuleAccessGuard (usado via @UseGuards() em vários módulos de feature —
// motoristas, veiculos, etc.) depende de TenantsService. Sem @Global(), cada módulo
// consumidor precisaria importar TenantsModule explicitamente para o Nest conseguir
// resolver essa dependência na hora de instanciar o guard.
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([Tenant, ServiceCategory]), SiemModule],
  controllers: [TenantsController],
  providers: [TenantsService, TenantReadinessService],
  exports: [TenantsService, TenantReadinessService],
})
export class TenantsModule {}
