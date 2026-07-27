import { IsEnum, IsOptional, IsString, IsBoolean, IsObject, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TipoJuridicoDocumento } from '../entities/juridico-documento.entity';

export class CreateJuridicoDocumentoDto {
  @ApiProperty()
  @IsUUID()
  tenantId: string;

  @ApiProperty({ enum: TipoJuridicoDocumento })
  @IsEnum(TipoJuridicoDocumento)
  tipo: TipoJuridicoDocumento;

  @ApiProperty()
  @IsString()
  titulo: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  ativo?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  arquivoBase64?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  arquivoNome?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
