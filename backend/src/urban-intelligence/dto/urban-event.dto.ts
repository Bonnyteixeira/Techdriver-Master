import { IsString, IsOptional, IsEnum, IsUUID, IsNumber, IsDateString, MaxLength, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UrbanEventTipo, UrbanEventImpacto, UrbanEventStatus } from '../entities/urban-event.entity';

// Teto de sanidade pro raio de impacto — não representa nenhuma regra de
// negócio real (o campo é só metadado de exibição, ver comentário na
// entidade), apenas evita um valor absurdo (ex.: alguém digitando o raio em
// metros quando queria km) persistir sem checagem nenhuma.
const RAIO_IMPACTO_MAX_METROS = 50_000;

export class CreateUrbanEventDto {
  @ApiProperty() @IsString() @MaxLength(160) nome: string;
  @ApiProperty({ enum: UrbanEventTipo }) @IsEnum(UrbanEventTipo) tipo: UrbanEventTipo;
  @ApiProperty() @IsUUID() cidadeId: string;
  @ApiProperty() @IsDateString() dataInicio: string;
  @ApiProperty() @IsDateString() dataFim: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(-90) @Max(90) lat?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(-180) @Max(180) lng?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(RAIO_IMPACTO_MAX_METROS) raioImpactoMetros?: number;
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
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(-90) @Max(90) lat?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(-180) @Max(180) lng?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(RAIO_IMPACTO_MAX_METROS) raioImpactoMetros?: number;
  @ApiPropertyOptional({ enum: UrbanEventImpacto }) @IsOptional() @IsEnum(UrbanEventImpacto) impactoEsperado?: UrbanEventImpacto;
  @ApiPropertyOptional({ enum: UrbanEventStatus }) @IsOptional() @IsEnum(UrbanEventStatus) status?: UrbanEventStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() local?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
}
