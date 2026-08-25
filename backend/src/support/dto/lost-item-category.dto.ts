import { IsString, IsOptional, IsBoolean, IsInt, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateLostItemCategoryDto {
  @ApiProperty() @IsString() @MaxLength(80) nome: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
}

export class UpdateLostItemCategoryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() ativo?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
}
