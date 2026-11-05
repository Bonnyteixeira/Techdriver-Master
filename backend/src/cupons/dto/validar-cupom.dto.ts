import { IsString, IsUUID, IsNumber, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ValidarCupomDto {
  @ApiProperty() @IsString()
  codigo: string;

  @ApiProperty() @IsUUID()
  passageiroId: string;

  @ApiPropertyOptional() @IsOptional() @IsNumber()
  valorCorrida?: number;

  // F3-15 — a prévia confere a categoria escolhida (cupom de categoria só vale nela).
  @ApiPropertyOptional() @IsOptional() @IsUUID()
  categoriaId?: string;
}
