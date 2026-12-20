import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsInt, IsObject, IsOptional, IsString, MaxLength, Min, ValidateIf } from 'class-validator';

// Seções da política: cada uma é validada por inteiro em validarPolitica()
// (progressao.regras.ts) — aqui só a forma. `null` (franquia) = volta a herdar
// o padrão da Matriz.
export class SalvarPoliticaDto {
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsBoolean() ativo?: boolean | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsObject() avaliacao?: Record<string, unknown> | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsArray() perfis?: Record<string, unknown>[] | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsObject() niveis?: Record<string, unknown> | null;
}

export class SalvarRequisitoCategoriaDto {
  @ApiPropertyOptional() @IsBoolean() entrada: boolean;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(30) perfilId?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsObject() personalizado?: Record<string, number> | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsObject() veiculo?: Record<string, unknown> | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) ordem?: number;
}

export class DecisaoManualDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) motivo?: string;
}

export class AlterarRecebimentoDto {
  @ApiPropertyOptional() @IsBoolean() recebendo: boolean;
}
