import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Passageiro } from './entities/passageiro.entity';
import { PassageirosService } from './passageiros.service';
import { PassageirosController } from './passageiros.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Passageiro])],
  controllers: [PassageirosController],
  providers: [PassageirosService],
  exports: [PassageirosService],
})
export class PassageirosModule {}
