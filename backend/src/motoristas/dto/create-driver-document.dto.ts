import { IsString, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';

export class CreateDriverDocumentDto {
  @ApiProperty()
  @IsUUID()
  motoristaId: string;

  @ApiProperty()
  @IsUUID()
  tipoDocumentoId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsSafeFileBase64({ message: 'Documento inválido — apenas PDF, JPG e PNG são permitidos, até 10MB' })
  arquivoBase64?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  arquivoNome?: string;
}
