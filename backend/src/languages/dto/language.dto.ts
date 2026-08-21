import { IsString, IsOptional, IsBoolean, IsInt, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateLanguageDto {
  @ApiProperty({ example: 'fr-FR' }) @IsString() @MaxLength(10) codigo: string;
  @ApiProperty({ example: 'Français' }) @IsString() @MaxLength(80) nome: string;
  @ApiProperty({ example: '🇫🇷' }) @IsString() @MaxLength(8) bandeira: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
}

export class UpdateLanguageDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(8) bandeira?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() ativo?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() padrao?: boolean;
}

export class UpdateMyLanguageDto {
  @ApiProperty({ example: 'en-US' }) @IsString() @MaxLength(10) language: string;
}
