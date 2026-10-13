import { IsString, IsOptional, Matches, MaxLength, IsIn, IsBoolean } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

const HEX_COLOR = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

// URL http/https OU data:image/... OU caminho relativo /algo — nunca
// javascript:, file:, data:text/html, etc. (auditoria Minha Marca — MM-03).
const SAFE_ASSET_URL = /^(https?:\/\/[^\s]+|data:image\/(png|jpe?g|webp|svg\+xml);base64,[A-Za-z0-9+/=]+|\/[^\s]*)$/i;

// Fontes homologadas — o mesmo conjunto listado no seletor do frontend
// (frontend/src/modules/minha-marca/pages/index.tsx). Antes o backend aceitava
// qualquer string, abrindo CSS injection quando/se `fontFamily` for renderizada
// em `style` (MM-03).
export const FONTES_HOMOLOGADAS = ['Inter', 'Roboto', 'Poppins', 'Nunito', 'Lato'] as const;

export class UpdateBrandingDto {
  @ApiPropertyOptional({ example: 'Move Brasil' })
  @IsOptional() @IsString() @MaxLength(60, { message: 'appName deve ter no máximo 60 caracteres' })
  appName?: string;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/logo.png', description: 'URL http(s), data:image/... ou caminho relativo. PNG, SVG ou WEBP.' })
  @IsOptional() @IsString() @MaxLength(2048)
  @Matches(SAFE_ASSET_URL, { message: 'logoUrl deve ser uma URL http(s), data:image ou caminho relativo válido' })
  logoUrl?: string;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/icon.png' })
  @IsOptional() @IsString() @MaxLength(2048)
  @Matches(SAFE_ASSET_URL, { message: 'iconUrl deve ser uma URL http(s), data:image ou caminho relativo válido' })
  iconUrl?: string;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/splash.png' })
  @IsOptional() @IsString() @MaxLength(2048)
  @Matches(SAFE_ASSET_URL, { message: 'splashUrl deve ser uma URL http(s), data:image ou caminho relativo válido' })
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
  @IsOptional() @IsIn(FONTES_HOMOLOGADAS, { message: 'fontFamily deve ser uma das fontes homologadas: Inter, Roboto, Poppins, Nunito, Lato' })
  fontFamily?: string;

  @ApiPropertyOptional({ example: true, description: 'White Label: aplicar a marca (logo, nome e cores) também ao Painel dos usuários da operação' })
  @IsOptional() @IsBoolean({ message: 'painelUsaMarca deve ser verdadeiro ou falso' })
  painelUsaMarca?: boolean;
}
