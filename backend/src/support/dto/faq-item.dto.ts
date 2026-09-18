import { IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { KnowledgeCategoria } from '../entities/support-knowledge-article.entity';

export class CreateFaqItemDto {
  @ApiProperty() @IsString() pergunta: string;
  @ApiProperty() @IsString() resposta: string;
  @ApiProperty({ enum: KnowledgeCategoria }) @IsEnum(KnowledgeCategoria) categoria: KnowledgeCategoria;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) ordem?: number;
}

export class UpdateFaqItemDto {
  @ApiPropertyOptional() @IsOptional() @IsString() pergunta?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() resposta?: string;
  @ApiPropertyOptional({ enum: KnowledgeCategoria }) @IsOptional() @IsEnum(KnowledgeCategoria) categoria?: KnowledgeCategoria;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) ordem?: number;
}
