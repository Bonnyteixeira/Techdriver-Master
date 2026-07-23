import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomService } from './entities/custom-service.entity';
import { CustomServiceCategory } from './entities/custom-service-category.entity';
import { CustomServicesService } from './custom-services.service';
import { CustomServicesController } from './custom-services.controller';

@Module({
  imports: [TypeOrmModule.forFeature([CustomService, CustomServiceCategory])],
  controllers: [CustomServicesController],
  providers: [CustomServicesService],
  exports: [CustomServicesService],
})
export class CustomServicesModule {}
