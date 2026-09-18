import { ArrayMaxSize, IsArray, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { KnowledgeCategoria, KnowledgeStatus } from '../entities/support-knowledge-article.entity';

export class CreateKnowledgeArticleDto {
  @ApiProperty() @IsString() @MaxLength(160) titulo: string;
  @ApiProperty({ enum: KnowledgeCategoria }) @IsEnum(KnowledgeCategoria) categoria: KnowledgeCategoria;
  @ApiProperty() @IsString() conteudo: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(20) tags?: string[];
  @ApiPropertyOptional({ enum: KnowledgeStatus }) @IsOptional() @IsEnum(KnowledgeStatus) status?: KnowledgeStatus;
}

export class UpdateKnowledgeArticleDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) titulo?: string;
  @ApiPropertyOptional({ enum: KnowledgeCategoria }) @IsOptional() @IsEnum(KnowledgeCategoria) categoria?: KnowledgeCategoria;
  @ApiPropertyOptional() @IsOptional() @IsString() conteudo?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(20) tags?: string[];
  @ApiPropertyOptional({ enum: KnowledgeStatus }) @IsOptional() @IsEnum(KnowledgeStatus) status?: KnowledgeStatus;
}
