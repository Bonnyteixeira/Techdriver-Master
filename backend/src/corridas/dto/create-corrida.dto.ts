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
}
