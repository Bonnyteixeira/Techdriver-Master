import { Module } from '@nestjs/common';
import { PublicLocationsService } from './public-locations.service';
import { PublicLocationsController } from './public-locations.controller';

// Sem TypeOrmModule.forFeature: lê Tenant via DataSource.getRepository()
// direto, mesmo padrão de DriverRegistrationModule.
@Module({
  controllers: [PublicLocationsController],
  providers: [PublicLocationsService],
})
export class PublicLocationsModule {}
