import { IsString, IsOptional, Matches } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

const HEX_COLOR = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

export class UpdateBrandingDto {
  @ApiPropertyOptional({ example: 'Move Brasil' })
  @IsOptional() @IsString()
  appName?: string;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/logo.png', description: 'PNG, SVG ou WEBP' })
  @IsOptional() @IsString()
  logoUrl?: string;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/icon.png' })
  @IsOptional() @IsString()
  iconUrl?: string;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/splash.png' })
  @IsOptional() @IsString()
  splashUrl?: string;

  @ApiPropertyOptional({ example: '#0055FF' })
  @IsOptional() @Matches(HEX_COLOR, { message: 'primaryColor deve ser uma cor hexadecimal válida' })
  primaryColor?: string;

  @ApiPropertyOptional({ example: '#111111' })
  @IsOptional() @Matches(HEX_COLOR, { message: 'secondaryColor deve ser uma cor hexadecimal válida' })
  secondaryColor?: string;

  @ApiPropertyOptional({ example: '#FF6600' })
  @IsOptional() @Matches(HEX_COLOR, { message: 'accentColor deve ser uma cor hexadecimal válida' })
  accentColor?: string;

  @ApiPropertyOptional({ example: 'Inter', description: 'Fonte homologada: Inter, Roboto, Poppins, Nunito, Lato' })
  @IsOptional() @IsString()
  fontFamily?: string;
}
