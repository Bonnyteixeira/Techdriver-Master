import { IsUUID, IsOptional, IsDateString, IsEnum, IsInt, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SubscriptionPaymentMethod } from '../entities/driver-subscription.entity';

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

  @ApiPropertyOptional({ minimum: 1, maximum: 4, default: 1, description: 'Só relevante quando paymentMethod = PARCELADO' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  installments?: number;
}
