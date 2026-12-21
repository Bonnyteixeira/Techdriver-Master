import { IsString, IsOptional, IsEnum, IsInt, IsNumber, Min, Max, MaxLength, Matches } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CustomServiceStatus } from '../entities/custom-service.entity';
import { CustomServiceCategoryStatus } from '../entities/custom-service-category.entity';

export class CreateCustomServiceCategoryDto {
  @ApiProperty() @IsString() @MaxLength(120) nome: string;
  @ApiPropertyOptional() @IsOptional() @IsString() icone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cor?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
  @ApiPropertyOptional({ enum: CustomServiceCategoryStatus }) @IsOptional() @IsEnum(CustomServiceCategoryStatus) status?: CustomServiceCategoryStatus;
}

export class UpdateCustomServiceCategoryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() icone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cor?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
  @ApiPropertyOptional({ enum: CustomServiceCategoryStatus }) @IsOptional() @IsEnum(CustomServiceCategoryStatus) status?: CustomServiceCategoryStatus;
}

// Modelo simples (2026-12): nome, descrição, ícone, cor e PREÇO FIXO em reais.
// A configuração avançada (`config` livre) não é mais aceita — o servidor
// monta `config.precificacao` a partir de `valor`. Passageiro e motorista
// sempre enxergam o serviço (disponibilidade AMBOS), por isso ela também
// não é mais um campo de entrada.
const ICONE = /^[A-Za-z]{2,40}$/;
const COR = /^#[0-9A-Fa-f]{6}$/;

export class CreateCustomServiceDto {
  @ApiProperty() @IsString() @MaxLength(60) nome: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(240) descricao?: string;
  @ApiPropertyOptional({ example: 'Wifi' }) @IsOptional() @IsString() @Matches(ICONE) icone?: string;
  @ApiPropertyOptional({ example: '#0055FF' }) @IsOptional() @IsString() @Matches(COR) cor?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) ordem?: number;
  @ApiProperty({ description: 'Preço fixo em reais somado à corrida', example: 8 })
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(999.99) valor: number;
  @ApiPropertyOptional({ enum: [CustomServiceStatus.ATIVO, CustomServiceStatus.INATIVO] })
  @IsOptional() @IsEnum(CustomServiceStatus) status?: CustomServiceStatus;
}

export class UpdateCustomServiceDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(240) descricao?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(ICONE) icone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(COR) cor?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) ordem?: number;
  @ApiPropertyOptional({ description: 'Preço fixo em reais' })
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(999.99) valor?: number;
  @ApiPropertyOptional({ enum: CustomServiceStatus }) @IsOptional() @IsEnum(CustomServiceStatus) status?: CustomServiceStatus;
  // Gate Final (Achado E — Mass Assignment): `utilizacao`/`receita` nunca
  // são aceitos aqui — só refletem consumo real de corridas.
}
