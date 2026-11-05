import {
  IsString, IsEnum, IsOptional, IsArray, IsNumber, ValidateNested,
  MinLength, MaxLength, Min, Max, Matches, ArrayMaxSize, IsIn, IsUUID, IsInt,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PartialType, OmitType, ApiProperty } from '@nestjs/swagger';
import {
  DynamicFareStatus, DynamicFareApplication, DynamicFareChargeType, DynamicFareGeoScope,
  DynamicFareCombineMode,
} from '../entities/dynamic-fare-rule.entity';

export const DIAS_VALIDOS = [
  'Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira',
  'Quinta-feira', 'Sexta-feira', 'Sábado',
] as const;

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const PERCENTUAL_MAX = 500;
const VALOR_FIXO_MAX = 1000; // R$ — teto de sanidade do acréscimo absoluto

class DynamicFareTimeRangeDto {
  @ApiProperty() @IsString() @MaxLength(64) id: string;
  @ApiProperty({ example: '18:00' }) @IsString() @Matches(HHMM, { message: 'horaInicio deve ser HH:MM (00:00–23:59)' }) horaInicio: string;
  @ApiProperty({ example: '22:00' }) @IsString() @Matches(HHMM, { message: 'horaFim deve ser HH:MM (00:00–23:59)' }) horaFim: string;
  @ApiProperty({ minimum: 0, maximum: PERCENTUAL_MAX })
  @IsNumber() @Min(0, { message: 'percentual não pode ser negativo' }) @Max(PERCENTUAL_MAX, { message: `percentual máximo é ${PERCENTUAL_MAX}%` })
  percentual: number;
  // Achado 6
  @ApiProperty({ required: false, enum: DynamicFareChargeType })
  @IsOptional() @IsEnum(DynamicFareChargeType) tipo?: DynamicFareChargeType;
  @ApiProperty({ required: false, minimum: 0, maximum: VALOR_FIXO_MAX })
  @IsOptional() @IsNumber() @Min(0, { message: 'valorFixo não pode ser negativo' }) @Max(VALOR_FIXO_MAX, { message: `valorFixo máximo é R$ ${VALOR_FIXO_MAX}` })
  valorFixo?: number;
}

export class CreateDynamicFareRuleDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(160) nome: string;

  @ApiProperty({ required: false })
  @IsOptional() @IsString() @MaxLength(1000) descricao?: string;

  @ApiProperty({ required: false, enum: DynamicFareStatus })
  @IsOptional() @IsEnum(DynamicFareStatus) status?: DynamicFareStatus;

  @ApiProperty({ type: [String], enum: DIAS_VALIDOS })
  @IsArray() @ArrayMaxSize(7) @IsString({ each: true })
  @IsIn(DIAS_VALIDOS as unknown as string[], { each: true, message: 'dia inválido — use o nome em português (ex.: "Segunda-feira")' })
  dias: string[];

  @ApiProperty({ type: [DynamicFareTimeRangeDto] })
  @IsArray() @ArrayMaxSize(48) @ValidateNested({ each: true }) @Type(() => DynamicFareTimeRangeDto)
  horarios: DynamicFareTimeRangeDto[];

  @ApiProperty({ enum: DynamicFareApplication })
  @IsEnum(DynamicFareApplication) aplicacao: DynamicFareApplication;

  @ApiProperty({ type: [String], required: false })
  @IsOptional() @IsArray() @ArrayMaxSize(200) @IsUUID('4', { each: true, message: 'categoriasIds deve conter UUIDs de categorias' })
  categoriasIds?: string[];

  // Achado 5
  @ApiProperty({ required: false, default: 0 })
  @IsOptional() @IsInt() @Min(0) @Max(1000) prioridade?: number;

  // Achado 7
  @ApiProperty({ type: [String], required: false })
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsUUID('4', { each: true, message: 'geofenceIds deve conter UUIDs de cercas' })
  geofenceIds?: string[];

  @ApiProperty({ required: false, enum: DynamicFareGeoScope })
  @IsOptional() @IsEnum(DynamicFareGeoScope) geoEscopo?: DynamicFareGeoScope;

  // F2-12 — só vale com demanda alta (pedidos aguardando ÷ motoristas online ≥ X). null = sempre.
  @ApiProperty({ required: false, nullable: true, example: 1.5 })
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.1) @Max(100) demandaMinima?: number | null;

  @ApiProperty({ required: false })
  @IsOptional() @IsUUID('4') tenantId?: string;
}

// PATCH parcial, sem `tenantId` (reatribuir tenant é escalada cross-tenant).
export class UpdateDynamicFareRuleDto extends PartialType(
  OmitType(CreateDynamicFareRuleDto, ['tenantId'] as const),
) {}

// Achado 5 — configuração de combinação do tenant.
export class DynamicFareTenantConfigDto {
  @ApiProperty({ enum: DynamicFareCombineMode })
  @IsEnum(DynamicFareCombineMode) modoCombinacao: DynamicFareCombineMode;
}
