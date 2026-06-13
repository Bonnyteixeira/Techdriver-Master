import { IsString, IsEnum, IsOptional, IsBoolean, IsNumber, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ServiceType } from '../entities/service-category.entity';
import { Type } from 'class-transformer';

export class CreateServiceCategoryDto {
  @ApiProperty({ example: 'Mototáxi' })
  @IsString()
  name: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ServiceType, default: ServiceType.PASSENGER })
  @IsEnum(ServiceType)
  serviceType: ServiceType;

  @ApiProperty({ example: 3.5 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  baseFare: number;

  @ApiProperty({ example: 2.1 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  pricePerKm: number;

  @ApiProperty({ example: 0.4 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  pricePerMinute: number;

  @ApiProperty({ example: 6.0 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  minimumFare: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @ApiProperty({ required: false, default: true })
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  allowsScheduling?: boolean;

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
