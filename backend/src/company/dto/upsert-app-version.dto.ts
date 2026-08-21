import { IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AppPlatform } from '../entities/app-version.entity';

export class UpsertAppVersionDto {
  @ApiProperty({ enum: AppPlatform })
  @IsEnum(AppPlatform)
  plataforma: AppPlatform;

  @ApiProperty({ example: '1.0.0', description: 'Deve casar com a versão do binário publicado.' })
  @IsString()
  versao: string;

  @ApiProperty({ example: '100', description: 'versionCode no Android / build number no iOS.' })
  @IsString()
  build: string;

  @ApiProperty({ example: '2026-08-19' })
  @IsDateString()
  dataLancamento: string;

  @ApiPropertyOptional({ description: 'Notas da versão (changelog).' })
  @IsOptional()
  @IsString()
  notas?: string;
}
