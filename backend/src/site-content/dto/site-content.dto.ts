import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SiteLeadStatus } from '../entities/site-lead.entity';

export class SalvarRascunhoDto {
  @ApiProperty({ description: 'Conteúdo completo da seção — validado contra a definição dela (site-content.secoes.ts).' })
  @IsObject()
  conteudo: Record<string, unknown>;
}

export class PublicarDto {
  @ApiPropertyOptional({ description: 'Seções a publicar. Omitido = todos os rascunhos.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  chaves?: string[];
}

export class EnviarMidiaDto {
  @ApiProperty({ description: 'data:image/...;base64,... (JPG, PNG ou WEBP, até 5 MB)' })
  @IsString()
  @MaxLength(7_200_000)
  dataUrl: string;

  @ApiProperty({ example: 'carrossel-1.jpg' })
  @IsString()
  @MaxLength(200)
  nome: string;
}

export class AtualizarSiteLeadDto {
  @ApiPropertyOptional({ enum: SiteLeadStatus })
  @IsOptional()
  @IsEnum(SiteLeadStatus)
  status?: SiteLeadStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  lido?: boolean;
}
