import { IsString, IsEnum, IsOptional, IsNumber, IsUUID, Length, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CityType } from '../entities/city.entity';

export class CreateCityDto {
  @ApiProperty() @IsString() name: string;
  @ApiProperty({ maxLength: 2 }) @IsString() @Length(2, 2) state: string;
  @ApiPropertyOptional() @IsOptional() @IsString() country?: string;
  @ApiProperty({ enum: CityType }) @IsEnum(CityType) cityType: CityType;
  @ApiPropertyOptional() @IsOptional() @IsUUID() tenantId?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1) @Max(500) radiusKm?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
}
