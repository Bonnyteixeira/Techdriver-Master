import { IsString, IsOptional, IsBoolean, IsInt, IsEnum, IsArray, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { HelpArticleStatus, HelpArticleAnexo } from '../entities/help-article.entity';

export class CreateHelpArticleDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoriaId?: string | null;
  @ApiProperty() @IsString() @MaxLength(160) titulo: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(280) resumo?: string | null;
  @ApiProperty() @IsString() conteudo: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() tags?: string[];
  @ApiPropertyOptional({ enum: HelpArticleStatus }) @IsOptional() @IsEnum(HelpArticleStatus) status?: HelpArticleStatus;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() destaque?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
  @ApiPropertyOptional({ type: [String], description: 'URLs das imagens (já hospedadas)' }) @IsOptional() @IsArray() imagens?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() videoUrl?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsArray() anexos?: HelpArticleAnexo[];
}

export class UpdateHelpArticleDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoriaId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) titulo?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(280) resumo?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() conteudo?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() tags?: string[];
  @ApiPropertyOptional({ enum: HelpArticleStatus }) @IsOptional() @IsEnum(HelpArticleStatus) status?: HelpArticleStatus;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() destaque?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() imagens?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() videoUrl?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsArray() anexos?: HelpArticleAnexo[];
}
