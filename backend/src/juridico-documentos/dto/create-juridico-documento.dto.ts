import { IsEnum, IsOptional, IsString, IsBoolean, IsObject, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TipoJuridicoDocumento } from '../entities/juridico-documento.entity';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';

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
  @IsSafeFileBase64({ message: 'Documento inválido — apenas PDF, JPG e PNG são permitidos, até 10MB' })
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
