import { IsUUID, IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentMethod } from '../entities/payment.entity';

export class CreatePaymentDto {
  @ApiProperty() @IsUUID() rideId: string;
  @ApiProperty() @IsUUID() tenantId: string;
  @ApiProperty() @IsUUID() passengerId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() driverId?: string;
  @ApiProperty() @IsNumber() @Min(0) amount: number;
  @ApiProperty({ enum: PaymentMethod }) @IsEnum(PaymentMethod) method: PaymentMethod;
  @ApiPropertyOptional() @IsOptional() @IsString() externalId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() asaasCustomerId?: string;
}
