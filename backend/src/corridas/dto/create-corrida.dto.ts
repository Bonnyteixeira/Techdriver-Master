import { IsString, IsOptional, IsEnum, IsNumber, IsUUID, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PagamentoMetodo } from '../entities/corrida.entity';

// Parada intermediária — sem uso real ainda (nenhum fluxo do passageiro
// envia isto hoje), mas já prepara a estrutura pro `Corrida.paradas` que a
// Tela de Oferta do motorista já sabe exibir condicionalmente.
export class ParadaDto {
  @ApiProperty()
  @IsString()
  endereco: string;

  @ApiProperty()
  @IsNumber()
  lat: number;

  @ApiProperty()
  @IsNumber()
  lng: number;
}

export class CreateCorridaDto {
  @ApiProperty()
  @IsUUID()
  tenantId: string;

  @ApiProperty()
  @IsUUID()
  passageiroId: string;

  @ApiProperty()
  @IsString()
  origemEndereco: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  origemLat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  origemLng?: number;

  @ApiProperty()
  @IsString()
  destinoEndereco: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  destinoLat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  destinoLng?: number;

  @ApiPropertyOptional({ enum: PagamentoMetodo })
  @IsOptional()
  @IsEnum(PagamentoMetodo)
  pagamentoMetodo?: PagamentoMetodo;

  // Categoria real do serviço solicitado — sem isso, regras de Tarifa
  // Dinâmica com aplicação ESPECIFICAS (por categoria) não têm como ser
  // resolvidas no fechamento automático da corrida (ver DynamicFaresService.calcularAcrescimoTotal).
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoriaId?: string;

  // Serviços Personalizados solicitados (CustomService.id) — catálogo real já
  // usado no autocadastro do motorista, nunca um serviço fixo. Opcional:
  // nenhum selecionado é um pedido válido (corrida sem adicional nenhum).
  @ApiPropertyOptional({ type: [String], description: 'CustomService.id dos Serviços Personalizados solicitados' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  serviceOptionIds?: string[];

  @ApiPropertyOptional({ type: [ParadaDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParadaDto)
  paradas?: ParadaDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  observacaoPassageiro?: string;

  // Só grava o código validado (POST /cupons/validar chamado antes, na tela
  // de Solicitar Corrida) — NÃO aplica desconto automaticamente aqui nem em
  // finalizar(). Gap real conhecido: falta ligar isto ao valor final
  // cobrado + CuponsService.incrementarUso(), deixado explicitamente pra
  // uma próxima passada (mexer em finalizar() sem poder testar o ciclo
  // completo de corrida ao vivo é risco alto demais pra fazer às cegas).
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cupomCodigo?: string;
}
