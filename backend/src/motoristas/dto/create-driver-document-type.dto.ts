import { IsString, IsOptional, IsInt, IsBoolean, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateDriverDocumentTypeDto {
  @ApiProperty()
  @IsString()
  nome: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descricao?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tipoArquivo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  quantidadeArquivos?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  tamanhoMaximoMb?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  ordem?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  obrigatorio?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  exigirFrenteVerso?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  permitirReenvio?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  exigirAprovacaoManual?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  controlarVencimento?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  ativo?: boolean;
}
