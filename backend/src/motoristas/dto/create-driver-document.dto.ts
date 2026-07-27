import { IsString, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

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
  arquivoBase64?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  arquivoNome?: string;
}
