import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OperationalRule } from './entities/operational-rule.entity';
import { OperationalRulesService } from './operational-rules.service';
import { OperationalRulesController } from './operational-rules.controller';

@Module({
  imports: [TypeOrmModule.forFeature([OperationalRule])],
  controllers: [OperationalRulesController],
  providers: [OperationalRulesService],
  exports: [OperationalRulesService],
})
export class OperationalRulesModule {}
