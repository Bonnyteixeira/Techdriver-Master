import { IsString, IsOptional, IsEnum, IsUUID, IsBoolean, IsNumber, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StrategicPointTipo } from '../entities/strategic-point.entity';

export class CreateStrategicPointDto {
  @ApiProperty() @IsString() @MaxLength(160) nome: string;
  @ApiProperty({ enum: StrategicPointTipo }) @IsEnum(StrategicPointTipo) tipo: StrategicPointTipo;
  @ApiProperty() @IsUUID() cidadeId: string;
  @ApiProperty() @IsNumber() lat: number;
  @ApiProperty() @IsNumber() lng: number;
  @ApiPropertyOptional() @IsOptional() @IsString() endereco?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() ativo?: boolean;
}

export class UpdateStrategicPointDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) nome?: string;
  @ApiPropertyOptional({ enum: StrategicPointTipo }) @IsOptional() @IsEnum(StrategicPointTipo) tipo?: StrategicPointTipo;
  @ApiPropertyOptional() @IsOptional() @IsUUID() cidadeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() lat?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() lng?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() endereco?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() ativo?: boolean;
}
