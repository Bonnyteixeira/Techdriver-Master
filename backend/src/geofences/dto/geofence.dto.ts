import {
  IsString, IsOptional, IsEnum, IsUUID, IsBoolean, IsArray, IsObject, IsNumber,
  IsInt, Min, Max, MaxLength, Matches, ValidateNested, ArrayMaxSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  GeofenceStatus, GeofenceTipoCobertura, GeofenceTipoDesenho,
  GeofenceCategoriaUrbana, GeofenceTipoAreaOperacional,
} from '../entities/geofence.entity';

const HEX_COR = /^#[0-9a-fA-F]{6}$/;
const RAIO_MAX_METROS = 200_000; // 200 km — teto de sanidade
// Teto de vértices no limite da API. Mais estrito que o backstop do motor
// (geo.util POLIGONO_MAX_VERTICES = 5000) — defesa em profundidade.
const POLIGONO_MAX_VERTICES_API = 2_000;

class LatLngDto {
  @ApiProperty({ example: -23.55 })
  @IsNumber() @Min(-90) @Max(90) lat: number;

  @ApiProperty({ example: -46.63 })
  @IsNumber() @Min(-180) @Max(180) lng: number;
}

class RegrasDto {
  @ApiProperty() @IsBoolean() permitirEmbarque: boolean;
  @ApiProperty() @IsBoolean() permitirDesembarque: boolean;
  @ApiProperty() @IsBoolean() permitirInicioCorrida: boolean;
  @ApiProperty() @IsBoolean() permitirFinalizacaoCorrida: boolean;
}

export class CreateGeofenceDto {
  @ApiProperty() @IsString() @MaxLength(160) nome: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) descricao?: string;
  @ApiPropertyOptional({ enum: GeofenceStatus }) @IsOptional() @IsEnum(GeofenceStatus) status?: GeofenceStatus;
  @ApiProperty() @IsUUID('4') cidadeId: string;

  // cidadeNome e tenantId NÃO são persistidos a partir daqui (cidadeNome é
  // resolvido por lookup ao ler; tenantId é sempre derivado do token). Aceitos
  // só porque o formulário manda o objeto inteiro e o ValidationPipe está com
  // forbidNonWhitelisted: true.
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) cidadeNome?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID('4') tenantId?: string;

  @ApiProperty({ enum: GeofenceTipoCobertura }) @IsEnum(GeofenceTipoCobertura) tipoCobertura: GeofenceTipoCobertura;
  @ApiProperty({ enum: GeofenceTipoDesenho }) @IsEnum(GeofenceTipoDesenho) tipoDesenho: GeofenceTipoDesenho;

  @ApiPropertyOptional({ type: [LatLngDto] })
  @IsOptional() @IsArray() @ArrayMaxSize(POLIGONO_MAX_VERTICES_API)
  @ValidateNested({ each: true }) @Type(() => LatLngDto)
  poligono?: LatLngDto[];

  @ApiPropertyOptional({ type: LatLngDto })
  @IsOptional() @ValidateNested() @Type(() => LatLngDto)
  circuloCentro?: LatLngDto | null;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(RAIO_MAX_METROS) circuloRaioMetros?: number;

  @ApiProperty({ type: LatLngDto })
  @ValidateNested() @Type(() => LatLngDto)
  centro: LatLngDto;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) areaKm2?: number;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() categoriasTodas?: boolean;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsArray() @ArrayMaxSize(200) @IsUUID('4', { each: true, message: 'categoriasIds deve conter UUIDs.' })
  categoriasIds?: string[];

  @ApiProperty({ type: RegrasDto })
  @ValidateNested() @Type(() => RegrasDto)
  regras: RegrasDto;

  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(HEX_COR, { message: 'cor deve ser hexadecimal (#RRGGBB).' }) cor?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(100) transparencia?: number;

  // Usados só pelas abas "Zonas Urbanas"/"Áreas Operacionais" da Central de
  // Inteligência Urbana — ver GeofenceCategoriaUrbana no entity.
  @ApiPropertyOptional({ enum: GeofenceCategoriaUrbana }) @IsOptional() @IsEnum(GeofenceCategoriaUrbana) categoriaUrbana?: GeofenceCategoriaUrbana;
  @ApiPropertyOptional({ enum: GeofenceTipoAreaOperacional }) @IsOptional() @IsEnum(GeofenceTipoAreaOperacional) tipoAreaOperacional?: GeofenceTipoAreaOperacional;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) multiplicadorTarifa?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(1000) prioridadeDistribuicao?: number;
}

export class UpdateGeofenceDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) descricao?: string;
  @ApiPropertyOptional({ enum: GeofenceStatus }) @IsOptional() @IsEnum(GeofenceStatus) status?: GeofenceStatus;
  @ApiPropertyOptional() @IsOptional() @IsUUID('4') cidadeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) cidadeNome?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID('4') tenantId?: string;
  @ApiPropertyOptional({ enum: GeofenceTipoCobertura }) @IsOptional() @IsEnum(GeofenceTipoCobertura) tipoCobertura?: GeofenceTipoCobertura;
  @ApiPropertyOptional({ enum: GeofenceTipoDesenho }) @IsOptional() @IsEnum(GeofenceTipoDesenho) tipoDesenho?: GeofenceTipoDesenho;

  @ApiPropertyOptional({ type: [LatLngDto] })
  @IsOptional() @IsArray() @ArrayMaxSize(POLIGONO_MAX_VERTICES_API)
  @ValidateNested({ each: true }) @Type(() => LatLngDto)
  poligono?: LatLngDto[];

  @ApiPropertyOptional({ type: LatLngDto })
  @IsOptional() @ValidateNested() @Type(() => LatLngDto)
  circuloCentro?: LatLngDto | null;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(RAIO_MAX_METROS) circuloRaioMetros?: number;

  @ApiPropertyOptional({ type: LatLngDto })
  @IsOptional() @ValidateNested() @Type(() => LatLngDto)
  centro?: LatLngDto;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) areaKm2?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() categoriasTodas?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsArray() @ArrayMaxSize(200) @IsUUID('4', { each: true, message: 'categoriasIds deve conter UUIDs.' })
  categoriasIds?: string[];

  @ApiPropertyOptional({ type: RegrasDto })
  @IsOptional() @ValidateNested() @Type(() => RegrasDto)
  regras?: RegrasDto;

  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(HEX_COR, { message: 'cor deve ser hexadecimal (#RRGGBB).' }) cor?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(100) transparencia?: number;
  @ApiPropertyOptional({ enum: GeofenceCategoriaUrbana }) @IsOptional() @IsEnum(GeofenceCategoriaUrbana) categoriaUrbana?: GeofenceCategoriaUrbana;
  @ApiPropertyOptional({ enum: GeofenceTipoAreaOperacional }) @IsOptional() @IsEnum(GeofenceTipoAreaOperacional) tipoAreaOperacional?: GeofenceTipoAreaOperacional;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) multiplicadorTarifa?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(1000) prioridadeDistribuicao?: number;
}
