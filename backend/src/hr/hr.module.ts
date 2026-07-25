import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HrService } from './hr.service';
import { HrController } from './hr.controller';
import { HrDepartment } from './entities/hr-department.entity';
import { HrFuncao } from './entities/hr-funcao.entity';
import { HrEmployee } from './entities/hr-employee.entity';

@Module({
  imports: [TypeOrmModule.forFeature([HrDepartment, HrFuncao, HrEmployee])],
  controllers: [HrController],
  providers: [HrService],
  exports: [HrService],
})
export class HrModule {}
