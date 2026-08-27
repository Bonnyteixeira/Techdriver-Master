import { IsString, IsOptional, IsUUID, IsNumber, IsBoolean, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateCriticalRouteDto {
  @ApiProperty() @IsString() @MaxLength(160) nome: string;
  @ApiProperty() @IsUUID() cidadeId: string;
  @ApiProperty() @IsString() origemEndereco: string;
  @ApiProperty() @IsNumber() origemLat: number;
  @ApiProperty() @IsNumber() origemLng: number;
  @ApiProperty() @IsString() destinoEndereco: string;
  @ApiProperty() @IsNumber() destinoLat: number;
  @ApiProperty() @IsNumber() destinoLng: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() ativa?: boolean;
}

export class UpdateCriticalRouteDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() cidadeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() origemEndereco?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() origemLat?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() origemLng?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() destinoEndereco?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() destinoLat?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() destinoLng?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() ativa?: boolean;
}
