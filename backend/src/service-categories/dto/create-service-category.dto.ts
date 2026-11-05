import { IsString, IsEnum, IsOptional, IsBoolean, IsNumber, IsInt, Min, Max, IsArray, MaxLength, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ServiceType, VehicleType } from '../entities/service-category.entity';
import { Type } from 'class-transformer';

// CAT-11 — validações de forma. Cor: hex (#RGB ou #RRGGBB). URL de asset:
// http(s), data:image ou caminho relativo — nunca javascript:/data:text/html.
const HEX_COLOR = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;
const SAFE_ASSET_URL = /^(https?:\/\/[^\s]+|data:image\/(png|jpe?g|webp|svg\+xml);base64,[A-Za-z0-9+/=]+|\/[^\s]*)$/i;

export class CreateServiceCategoryDto {
  @ApiProperty({ example: 'Executivo' })
  @IsString()
  @MaxLength(80, { message: 'name deve ter no máximo 80 caracteres' })
  name: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(500)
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
  @MaxLength(2048)
  @Matches(SAFE_ASSET_URL, { message: 'iconUrl deve ser uma URL http(s), data:image ou caminho relativo' })
  iconUrl?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(12_000_000, { message: 'imageUrl excede o tamanho máximo' })
  @Matches(SAFE_ASSET_URL, { message: 'imageUrl deve ser uma URL http(s), data:image ou caminho relativo' })
  imageUrl?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(12_000_000, { message: 'mainImageUrl excede o tamanho máximo' })
  @Matches(SAFE_ASSET_URL, { message: 'mainImageUrl deve ser uma URL http(s), data:image ou caminho relativo' })
  mainImageUrl?: string;

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(12_000_000, { each: true })
  @Matches(SAFE_ASSET_URL, { each: true, message: 'galleryImages deve conter URLs http(s), data:image ou caminhos relativos' })
  galleryImages?: string[];

  @ApiProperty({ required: false })
  @IsOptional()
  @Matches(HEX_COLOR, { message: 'primaryColor deve ser uma cor hexadecimal (#RGB ou #RRGGBB)' })
  primaryColor?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @Matches(HEX_COLOR, { message: 'secondaryColor deve ser uma cor hexadecimal (#RGB ou #RRGGBB)' })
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

  // RN-077 — capacidade, bagagem e pet (null = não informado).
  @ApiProperty({ required: false, nullable: true, example: 4 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  @Type(() => Number)
  maxPassengers?: number | null;

  @ApiProperty({ required: false, nullable: true, example: 2 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  @Type(() => Number)
  maxLuggage?: number | null;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  allowsPets?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  tenantId?: string;
}
