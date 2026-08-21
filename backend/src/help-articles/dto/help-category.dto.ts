import { IsString, IsOptional, IsBoolean, IsInt, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateHelpCategoryDto {
  @ApiProperty() @IsString() @MaxLength(80) nome: string;
  @ApiPropertyOptional() @IsOptional() @IsString() icone?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
}

export class UpdateHelpCategoryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() icone?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() ativo?: boolean;
}
