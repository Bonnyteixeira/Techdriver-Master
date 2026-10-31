import { IsEmail, IsEnum, IsObject, IsOptional, IsString, Length, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SiteLeadTipo } from '../entities/site-lead.entity';

// Envio PÚBLICO (sem login) dos formulários do site. Tudo com teto de
// tamanho; `dados` aceita só strings curtas (validado no service também).
export class CriarSiteLeadDto {
  @ApiProperty({ enum: SiteLeadTipo })
  @IsEnum(SiteLeadTipo)
  tipo: SiteLeadTipo;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  nome: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((_, v) => v !== '')
  @IsEmail({}, { message: 'E-mail inválido.' })
  @MaxLength(200)
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^[0-9()+\s-]{8,30}$/, { message: 'Telefone inválido.' })
  telefone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  cidade?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((_, v) => v !== '')
  @IsString()
  @Length(2, 2)
  estado?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  interesse?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  cidadeInteresse?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((_, v) => v !== '')
  @IsString()
  @Length(2, 2)
  estadoInteresse?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  mensagem?: string;

  @ApiPropertyOptional({ description: 'Demais campos do formulário (CEP, endereço, capital, experiência).' })
  @IsOptional()
  @IsObject()
  dados?: Record<string, string>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  pagina?: string;

  /** Campo-isca anti-robô: invisível para pessoas, deve chegar vazio. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}
