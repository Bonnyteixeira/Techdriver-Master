import { IsUUID, IsOptional, IsDateString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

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
}
