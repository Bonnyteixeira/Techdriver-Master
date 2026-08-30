import { IsString, IsOptional, IsUUID, IsNumber, IsBoolean, MaxLength, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateCriticalRouteDto {
  @ApiProperty() @IsString() @MaxLength(160) nome: string;
  @ApiProperty() @IsUUID() cidadeId: string;
  @ApiProperty() @IsString() origemEndereco: string;
  @ApiProperty() @IsNumber() @Min(-90) @Max(90) origemLat: number;
  @ApiProperty() @IsNumber() @Min(-180) @Max(180) origemLng: number;
  @ApiProperty() @IsString() destinoEndereco: string;
  @ApiProperty() @IsNumber() @Min(-90) @Max(90) destinoLat: number;
  @ApiProperty() @IsNumber() @Min(-180) @Max(180) destinoLng: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() ativa?: boolean;
}

export class UpdateCriticalRouteDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() cidadeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() origemEndereco?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(-90) @Max(90) origemLat?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(-180) @Max(180) origemLng?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() destinoEndereco?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(-90) @Max(90) destinoLat?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(-180) @Max(180) destinoLng?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() ativa?: boolean;
}
