import { IsArray, IsIn, IsOptional, IsDateString, IsInt, Min, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class CriteriosSegmentacaoDto {
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) franquiaIds?: string[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) cidades?: string[];
  @ApiPropertyOptional({ enum: ['MOTORISTAS', 'PASSAGEIROS', 'AMBOS'] }) @IsOptional() @IsIn(['MOTORISTAS', 'PASSAGEIROS', 'AMBOS']) publico?: string;
  @ApiPropertyOptional({ enum: ['ATIVOS', 'INATIVOS', 'TODOS'] }) @IsOptional() @IsIn(['ATIVOS', 'INATIVOS', 'TODOS']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() cadastradoApos?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) faixaUtilizacaoMin?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) faixaUtilizacaoMax?: number | null;
}
