import {
  IsString, IsEnum, IsNumber, IsOptional, IsInt,
  IsDateString, IsUUID, Min, Max, MinLength, MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TipoDesconto } from '../entities/cupom.entity';

export class CreateCupomDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID()
  tenantId?: string;

  @ApiProperty({ example: 'PRIMEIRAVIAGEM' })
  @IsString() @MinLength(3) @MaxLength(30)
  codigo: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  descricao?: string;

  @ApiProperty({ enum: TipoDesconto })
  @IsEnum(TipoDesconto)
  tipoDesconto: TipoDesconto;

  @ApiProperty({ example: 15 })
  @IsNumber() @Min(0.01)
  valorDesconto: number;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional() @IsNumber() @Min(0)
  valorMinimoCorrida?: number;

  @ApiPropertyOptional()
  @IsOptional() @IsInt() @Min(1)
  limiteUsoTotal?: number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional() @IsInt() @Min(1)
  limiteUsoPorUsuario?: number;

  @ApiPropertyOptional()
  @IsOptional() @IsDateString()
  validoDe?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsDateString()
  validoAte?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsUUID()
  cidadeId?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsUUID()
  categoriaId?: string;
}
