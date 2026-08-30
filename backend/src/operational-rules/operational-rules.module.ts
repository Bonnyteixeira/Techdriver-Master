import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OperationalRule } from './entities/operational-rule.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { OperationalRulesService } from './operational-rules.service';
import { OperationalRulesController } from './operational-rules.controller';

@Module({
  imports: [TypeOrmModule.forFeature([OperationalRule, Motorista, ServiceCategory])],
  controllers: [OperationalRulesController],
  providers: [OperationalRulesService],
  exports: [OperationalRulesService],
})
export class OperationalRulesModule {}
