import { IsString, IsOptional, IsUUID, IsEnum, IsArray } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TipoOcorrencia } from '../entities/ocorrencia.entity';

export class CreateOcorrenciaDto {
  @ApiProperty()
  @IsUUID()
  corridaId: string;

  @ApiProperty({ enum: TipoOcorrencia })
  @IsEnum(TipoOcorrencia)
  tipo: TipoOcorrencia;

  @ApiProperty()
  @IsString()
  descricao: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  anexos?: string[];
}
