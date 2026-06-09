import { IsOptional, IsEnum, IsNumber, IsString, IsUUID, Min, Max } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PagamentoMetodo, PagamentoStatus } from '../entities/corrida.entity';

export class UpdateCorridaDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  motoristaId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  veiculoId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  distanciaKm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  duracaoMinutos?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  valorTotal?: number;

  @ApiPropertyOptional({ enum: PagamentoMetodo })
  @IsOptional()
  @IsEnum(PagamentoMetodo)
  pagamentoMetodo?: PagamentoMetodo;

  @ApiPropertyOptional({ enum: PagamentoStatus })
  @IsOptional()
  @IsEnum(PagamentoStatus)
  pagamentoStatus?: PagamentoStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(5)
  ratingPassageiro?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(5)
  ratingMotorista?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  comentarioPassageiro?: string;
}
