import { IsString, IsOptional, IsEnum, IsNumber, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PagamentoMetodo } from '../entities/corrida.entity';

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
}
