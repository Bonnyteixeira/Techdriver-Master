import { IsString, IsOptional, IsUUID, IsEnum, IsObject, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { HrNivelHierarquico } from '../entities/hr-funcao.entity';

export class CreateHrFuncaoDto {
  @ApiProperty() @IsString() @MaxLength(160) nome: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departamentoId?: string | null;
  @ApiPropertyOptional({ enum: HrNivelHierarquico }) @IsOptional() @IsEnum(HrNivelHierarquico) nivelHierarquico?: HrNivelHierarquico;
  @ApiPropertyOptional({ description: 'Árvore de permissões padrão da função — { moduloId: { itemSlug: boolean } }' })
  @IsOptional() @IsObject() permissoesPadrao?: Record<string, Record<string, boolean>>;
}

export class UpdateHrFuncaoDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departamentoId?: string | null;
  @ApiPropertyOptional({ enum: HrNivelHierarquico }) @IsOptional() @IsEnum(HrNivelHierarquico) nivelHierarquico?: HrNivelHierarquico;
  @ApiPropertyOptional() @IsOptional() @IsObject() permissoesPadrao?: Record<string, Record<string, boolean>>;
}
