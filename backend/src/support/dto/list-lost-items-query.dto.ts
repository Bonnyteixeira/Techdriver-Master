import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

// F7-09 — consulta paginada dos protocolos de objeto perdido (passageiro e
// motorista). Antes a lista vinha inteira; limite com teto no servidor.
export const LOST_ITEMS_LIMITE_PADRAO = 20;
export const LOST_ITEMS_LIMITE_MAXIMO = 50;

export class ListLostItemsQueryDto {
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional({ default: LOST_ITEMS_LIMITE_PADRAO }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(LOST_ITEMS_LIMITE_MAXIMO) limit?: number;
}
