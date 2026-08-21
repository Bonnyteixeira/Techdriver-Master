import { IsBoolean, IsEnum, IsInt, IsOptional, IsUUID, IsUrl, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SocialNetwork } from '../entities/company-social-link.entity';

export class UpsertSocialLinkDto {
  @ApiPropertyOptional({ description: 'Omitido = link da Matriz, válido para toda a rede.' })
  @IsOptional()
  @IsUUID()
  tenantId?: string;

  @ApiProperty({ enum: SocialNetwork })
  @IsEnum(SocialNetwork)
  rede: SocialNetwork;

  @ApiProperty({ example: 'https://instagram.com/techdriver' })
  @IsUrl({ require_protocol: true }, { message: 'Informe a URL completa, começando por https://' })
  url: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  ativo?: boolean;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  ordem?: number;
}
