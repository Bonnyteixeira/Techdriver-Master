import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Payment } from '../payments/entities/payment.entity';
import { LiquidacaoService } from './liquidacao.service';
import { LiquidacaoController } from './liquidacao.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Payment])],
  controllers: [LiquidacaoController],
  providers: [LiquidacaoService],
})
export class LiquidacaoModule {}
