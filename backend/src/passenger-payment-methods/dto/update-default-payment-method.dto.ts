import { IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PagamentoMetodo } from '../../corridas/entities/corrida.entity';

export class UpdateDefaultPaymentMethodDto {
  @ApiProperty({ enum: PagamentoMetodo }) @IsEnum(PagamentoMetodo) metodo: PagamentoMetodo;
}
