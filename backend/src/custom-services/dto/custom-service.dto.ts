import { IsString, IsOptional, IsEnum, IsInt, IsUUID, IsObject, IsNumber, Min, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CustomServiceDisponibilidade, CustomServiceStatus } from '../entities/custom-service.entity';
import { CustomServiceCategoryStatus } from '../entities/custom-service-category.entity';

export class CreateCustomServiceCategoryDto {
  @ApiProperty() @IsString() @MaxLength(120) nome: string;
  @ApiPropertyOptional() @IsOptional() @IsString() icone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cor?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
}

export class UpdateCustomServiceCategoryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() icone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cor?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
  @ApiPropertyOptional({ enum: CustomServiceCategoryStatus }) @IsOptional() @IsEnum(CustomServiceCategoryStatus) status?: CustomServiceCategoryStatus;
}

export class CreateCustomServiceDto {
  @ApiProperty() @IsString() @MaxLength(160) nome: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nomeInterno?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() codigo?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoriaId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() icone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cor?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
  @ApiPropertyOptional({ enum: CustomServiceDisponibilidade }) @IsOptional() @IsEnum(CustomServiceDisponibilidade) disponibilidade?: CustomServiceDisponibilidade;
  @ApiPropertyOptional({ description: 'Precificação, compatibilidade, distribuição, regras e áreas — estrutura livre' })
  @IsOptional() @IsObject() config?: Record<string, unknown>;
}

export class UpdateCustomServiceDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nomeInterno?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() codigo?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoriaId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() icone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cor?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
  @ApiPropertyOptional({ enum: CustomServiceDisponibilidade }) @IsOptional() @IsEnum(CustomServiceDisponibilidade) disponibilidade?: CustomServiceDisponibilidade;
  @ApiPropertyOptional({ enum: CustomServiceStatus }) @IsOptional() @IsEnum(CustomServiceStatus) status?: CustomServiceStatus;
  @ApiPropertyOptional() @IsOptional() @IsObject() config?: Record<string, unknown>;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) utilizacao?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) receita?: number;
}
