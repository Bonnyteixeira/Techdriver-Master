import { IsUUID, IsOptional, IsDateString, IsNumber, Min, IsEnum } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DiariaStatus } from '../entities/driver-daily-payment.entity';

export class CreateDailyPaymentDto {
  @ApiProperty()
  @IsUUID()
  driverId: string;

  @ApiPropertyOptional({ description: 'Padrão: hoje' })
  @IsOptional()
  @IsDateString()
  referenceDate?: string;

  @ApiPropertyOptional({ description: 'Padrão: valor do plano DAILY_FEE/HYBRID ativo do motorista' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  value?: number;

  @ApiPropertyOptional({ enum: DiariaStatus, default: DiariaStatus.PENDENTE })
  @IsOptional()
  @IsEnum(DiariaStatus)
  status?: DiariaStatus;
}
