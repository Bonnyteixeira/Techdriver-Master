import { IsString, IsOptional, IsEnum, IsUUID, IsNumber, IsDateString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UrbanEventTipo, UrbanEventImpacto, UrbanEventStatus } from '../entities/urban-event.entity';

export class CreateUrbanEventDto {
  @ApiProperty() @IsString() @MaxLength(160) nome: string;
  @ApiProperty({ enum: UrbanEventTipo }) @IsEnum(UrbanEventTipo) tipo: UrbanEventTipo;
  @ApiProperty() @IsUUID() cidadeId: string;
  @ApiProperty() @IsDateString() dataInicio: string;
  @ApiProperty() @IsDateString() dataFim: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() lat?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() lng?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() raioImpactoMetros?: number;
  @ApiPropertyOptional({ enum: UrbanEventImpacto }) @IsOptional() @IsEnum(UrbanEventImpacto) impactoEsperado?: UrbanEventImpacto;
  @ApiPropertyOptional({ enum: UrbanEventStatus }) @IsOptional() @IsEnum(UrbanEventStatus) status?: UrbanEventStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() local?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
}

export class UpdateUrbanEventDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) nome?: string;
  @ApiPropertyOptional({ enum: UrbanEventTipo }) @IsOptional() @IsEnum(UrbanEventTipo) tipo?: UrbanEventTipo;
  @ApiPropertyOptional() @IsOptional() @IsUUID() cidadeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() dataInicio?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() dataFim?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() lat?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() lng?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() raioImpactoMetros?: number;
  @ApiPropertyOptional({ enum: UrbanEventImpacto }) @IsOptional() @IsEnum(UrbanEventImpacto) impactoEsperado?: UrbanEventImpacto;
  @ApiPropertyOptional({ enum: UrbanEventStatus }) @IsOptional() @IsEnum(UrbanEventStatus) status?: UrbanEventStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() local?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
}
