import { IsString, IsEnum, IsOptional, IsBoolean, IsNumber, Min, IsArray } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ServiceType, VehicleType } from '../entities/service-category.entity';
import { Type } from 'class-transformer';

export class CreateServiceCategoryDto {
  @ApiProperty({ example: 'Executivo' })
  @IsString()
  name: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ServiceType, default: ServiceType.PASSENGER, required: false })
  @IsOptional()
  @IsEnum(ServiceType)
  serviceType?: ServiceType;

  @ApiProperty({ enum: VehicleType, default: VehicleType.CARRO })
  @IsEnum(VehicleType)
  vehicleType: VehicleType;

  @ApiProperty({ example: 3.5 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  baseFare: number;

  @ApiProperty({ example: 1.8 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  pricePerKm: number;

  @ApiProperty({ example: 0.4 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  pricePerMinute: number;

  @ApiProperty({ example: 8.0 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  minimumFare: number;

  @ApiProperty({ example: 1.0 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  includedDistanceKm: number;

  @ApiProperty({ example: 5 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  includedTimeMinutes: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  mainImageUrl?: string;

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  galleryImages?: string[];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  primaryColor?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  secondaryColor?: string;

  @ApiProperty({ example: 5 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  toleranceMinutes: number;

  @ApiProperty({ example: 0.5 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  waitFeePerMinute: number;

  @ApiProperty({ example: 10 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  maxWaitMinutes: number;

  @ApiProperty({ example: 5.0 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  cancellationFee: number;

  @ApiProperty({ example: 2 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  freeCancellationMinutes: number;

  @ApiProperty({ required: false, default: true })
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  allowsScheduling?: boolean;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  allowsIntercity?: boolean;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  allowsInterstate?: boolean;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  requiresManualApproval?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  maxWeightKg?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  tenantId?: string;
}
