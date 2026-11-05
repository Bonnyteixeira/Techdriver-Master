import { IsUUID, IsOptional, IsDateString, IsEnum, IsInt, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MeioMensalidade, SubscriptionPaymentMethod } from '../entities/driver-subscription.entity';

export class CreateSubscriptionDto {
  @ApiProperty()
  @IsUUID()
  driverId: string;

  @ApiProperty()
  @IsUUID()
  planId: string;

  @ApiProperty({ required: false, description: 'Data de vencimento (null = sem expiração)' })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @ApiPropertyOptional({ enum: SubscriptionPaymentMethod, default: SubscriptionPaymentMethod.A_VISTA })
  @IsOptional()
  @IsEnum(SubscriptionPaymentMethod)
  paymentMethod?: SubscriptionPaymentMethod;

  @ApiPropertyOptional({ enum: MeioMensalidade, description: 'MEN-06 — meio da mensalidade (separado do nº de parcelas). Validado contra o paymentConfig do plano.' })
  @IsOptional()
  @IsEnum(MeioMensalidade)
  meio?: MeioMensalidade;

  @ApiPropertyOptional({ minimum: 1, maximum: 4, default: 1, description: 'Nº de parcelas: com `meio`, limitado pelo plano (boletoMaxParcelas/creditoMaxParcelas); sem `meio`, só relevante quando paymentMethod = PARCELADO' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  installments?: number;
}
