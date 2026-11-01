import {
  IsOptional, IsString, IsNumber, IsUUID, MaxLength, IsArray, ArrayMaxSize, ValidateNested, IsLatitude, IsLongitude,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MAX_PARADAS_CORRIDA } from './create-corrida.dto';

// P0-14 — mesma validação de coordenada e o mesmo teto de paradas do create
// (MAX_PARADAS_CORRIDA): antes `paradas` aqui não tinha nem ValidateNested,
// qualquer objeto passava e uma estimativa com 50 trechos era aceita.
export class EstimarParadaDto {
  @ApiProperty() @IsNumber() @IsLatitude() lat: number;
  @ApiProperty() @IsNumber() @IsLongitude() lng: number;
}

// Tela de Solicitar Corrida (app passageiro) — estimativa ANTES de criar a
// corrida. Só coordenadas: nenhum campo de identidade do passageiro
// (tenantId/categoriaId/serviços já bastam pra calcular, sem precisar saber
// QUEM está pedindo).
export class EstimarCorridaDto {
  @ApiProperty() @IsUUID() tenantId: string;
  @ApiProperty() @IsNumber() @IsLatitude() origemLat: number;
  @ApiProperty() @IsNumber() @IsLongitude() origemLng: number;
  @ApiProperty() @IsNumber() @IsLatitude() destinoLat: number;
  @ApiProperty() @IsNumber() @IsLongitude() destinoLng: number;
  @ApiPropertyOptional({ type: [EstimarParadaDto], maxItems: MAX_PARADAS_CORRIDA })
  @IsOptional() @IsArray()
  @ArrayMaxSize(MAX_PARADAS_CORRIDA, { message: `No máximo ${MAX_PARADAS_CORRIDA} paradas por corrida.` })
  @ValidateNested({ each: true }) @Type(() => EstimarParadaDto)
  paradas?: EstimarParadaDto[];
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoriaId?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsUUID('4', { each: true }) serviceOptionIds?: string[];
  // Aplica o desconto na pré-visualização (Solicitar Corrida). Código
  // inválido/expirado aqui nunca bloqueia a estimativa — só cai pro valor
  // cheio (ver CorridasService.estimarCorrida / cupomMensagem na resposta).
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) cupomCodigo?: string;
}
