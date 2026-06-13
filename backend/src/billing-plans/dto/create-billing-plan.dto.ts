import { IsString, IsNumber, IsEnum, IsOptional, IsBoolean, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { BillingType } from '../entities/driver-billing-plan.entity';

export class CreateBillingPlanDto {
  @ApiProperty({ example: 'Plano Profissional' })
  @IsString()
  name: string;

  @ApiProperty({ enum: BillingType, description: 'COMMISSION | DAILY_FEE | MONTHLY_SUBSCRIPTION | HYBRID' })
  @IsEnum(BillingType)
  billingType: BillingType;

  @ApiProperty({ description: 'Valor (% para comissão, R$ para diária/assinatura)', example: 15 })
  @IsNumber()
  @Min(0)
  value: number;

  @ApiProperty({ required: false, default: true })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
