import {
  IsOptional, IsString, IsNumber, IsUUID, MaxLength, IsArray, ArrayMaxSize, ArrayMinSize, ValidateNested, IsLatitude, IsLongitude,
  IsISO8601,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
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
  // RN-078 — estimativa para AGENDAR (ISO 8601 com fuso): o preço é calculado
  // para esse horário e a cotação só serve para agendar esse mesmo horário.
  @ApiPropertyOptional({ description: 'Horário agendado (ISO 8601). Ausente = corrida imediata.' })
  @IsOptional() @IsISO8601({ strict: true }) agendadoPara?: string;
}

// P2-08 — estimativa em lote para a lista de categorias da tela de corrida
// (substitui N chamadas a /estimar, uma por categoria). Mesmos pontos/paradas;
// sem serviços/cupom (são da categoria escolhida, que usa /estimar).
export const MAX_CATEGORIAS_LOTE = 20;

export class EstimarLoteDto extends OmitType(EstimarCorridaDto, ['categoriaId', 'serviceOptionIds', 'cupomCodigo'] as const) {
  @ApiProperty({ type: [String], maxItems: MAX_CATEGORIAS_LOTE })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(MAX_CATEGORIAS_LOTE)
  @IsUUID('4', { each: true })
  categoriaIds: string[];
}
