import { IsString, IsOptional, IsEnum, IsUUID, IsBoolean, IsArray, IsObject, IsNumber, Min, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { GeofenceStatus, GeofenceTipoCobertura, GeofenceTipoDesenho } from '../entities/geofence.entity';

export class CreateGeofenceDto {
  @ApiProperty() @IsString() @MaxLength(160) nome: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiPropertyOptional({ enum: GeofenceStatus }) @IsOptional() @IsEnum(GeofenceStatus) status?: GeofenceStatus;
  @ApiProperty() @IsUUID() cidadeId: string;
  // cidadeNome e tenantId não são persistidos a partir daqui (cidadeNome é resolvido
  // por lookup ao ler; tenantId é sempre derivado do token, nunca do corpo — ver
  // GeofencesService.create). Aceitos só porque o formulário manda o objeto inteiro e
  // o ValidationPipe está com forbidNonWhitelisted:true.
  @ApiPropertyOptional() @IsOptional() @IsString() cidadeNome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() tenantId?: string;
  @ApiProperty({ enum: GeofenceTipoCobertura }) @IsEnum(GeofenceTipoCobertura) tipoCobertura: GeofenceTipoCobertura;
  @ApiProperty({ enum: GeofenceTipoDesenho }) @IsEnum(GeofenceTipoDesenho) tipoDesenho: GeofenceTipoDesenho;
  @ApiPropertyOptional() @IsOptional() @IsArray() poligono?: { lat: number; lng: number }[];
  @ApiPropertyOptional() @IsOptional() @IsObject() circuloCentro?: { lat: number; lng: number } | null;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) circuloRaioMetros?: number;
  @ApiProperty() @IsObject() centro: { lat: number; lng: number };
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) areaKm2?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() categoriasTodas?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsArray() categoriasIds?: string[];
  @ApiProperty() @IsObject() regras: {
    permitirEmbarque: boolean;
    permitirDesembarque: boolean;
    permitirInicioCorrida: boolean;
    permitirFinalizacaoCorrida: boolean;
  };
  @ApiPropertyOptional() @IsOptional() @IsString() cor?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() transparencia?: number;
}

export class UpdateGeofenceDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiPropertyOptional({ enum: GeofenceStatus }) @IsOptional() @IsEnum(GeofenceStatus) status?: GeofenceStatus;
  @ApiPropertyOptional() @IsOptional() @IsUUID() cidadeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cidadeNome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() tenantId?: string;
  @ApiPropertyOptional({ enum: GeofenceTipoCobertura }) @IsOptional() @IsEnum(GeofenceTipoCobertura) tipoCobertura?: GeofenceTipoCobertura;
  @ApiPropertyOptional({ enum: GeofenceTipoDesenho }) @IsOptional() @IsEnum(GeofenceTipoDesenho) tipoDesenho?: GeofenceTipoDesenho;
  @ApiPropertyOptional() @IsOptional() @IsArray() poligono?: { lat: number; lng: number }[];
  @ApiPropertyOptional() @IsOptional() @IsObject() circuloCentro?: { lat: number; lng: number } | null;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) circuloRaioMetros?: number;
  @ApiPropertyOptional() @IsOptional() @IsObject() centro?: { lat: number; lng: number };
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) areaKm2?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() categoriasTodas?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsArray() categoriasIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsObject() regras?: {
    permitirEmbarque: boolean;
    permitirDesembarque: boolean;
    permitirInicioCorrida: boolean;
    permitirFinalizacaoCorrida: boolean;
  };
  @ApiPropertyOptional() @IsOptional() @IsString() cor?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() transparencia?: number;
}
