import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, ValidateNested } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PublicoTermo } from '../entities/legal-term.entity';

export class AceiteTermoDto {
  @ApiProperty({ example: 'TERMOS_USO' }) @Matches(/^[A-Z][A-Z_]{1,39}$/) documentType: string;
  @ApiProperty({ example: '1.0' }) @IsString() @MaxLength(20) versao: string;
}

export class AceitarTermosDto {
  @ApiProperty({ type: [AceiteTermoDto] })
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => AceiteTermoDto)
  aceites: AceiteTermoDto[];
}

export class PublicarTermoDto {
  @ApiProperty({ enum: PublicoTermo }) @IsEnum(PublicoTermo) publico: PublicoTermo;
  @ApiProperty({ example: 'TERMOS_USO' }) @Matches(/^[A-Z][A-Z_]{1,39}$/) documentType: string;
  @ApiProperty({ example: '1.1' }) @Matches(/^\d{1,3}(\.\d{1,3}){0,2}$/, { message: 'Versão no formato 1, 1.1 ou 1.1.1' }) versao: string;
  @ApiProperty() @IsNotEmpty() @MaxLength(200) titulo: string;
  @ApiProperty() @IsNotEmpty() @MaxLength(100000) conteudo: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() obrigatorio?: boolean;
}
