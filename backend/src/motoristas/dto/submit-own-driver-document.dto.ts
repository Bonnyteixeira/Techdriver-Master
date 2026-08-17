import { IsString, IsOptional, IsUUID, IsDateString, IsNotEmpty } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';

// POST /motoristas/documentos/minhas — o próprio motorista envia/reenvia um
// documento. Sem `motoristaId` (diferente de CreateDriverDocumentDto, usado
// pelo Painel Master): quem envia sempre é o motorista logado, resolvido
// pelo JWT no service — nunca aceito do corpo, pra não dar pra enviar em
// nome de outro motorista.
export class SubmitOwnDriverDocumentDto {
  @ApiProperty({ description: 'DriverDocumentType.id' })
  @IsUUID()
  tipoDocumentoId: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  arquivoNome: string;

  @ApiProperty()
  @IsSafeFileBase64({ message: 'Documento inválido — apenas PDF, JPG e PNG são permitidos, até 10MB' })
  arquivoBase64: string;

  @ApiPropertyOptional({ description: 'Só relevante quando o tipo controla vencimento (DriverDocumentType.controlarVencimento)' })
  @IsOptional()
  @IsDateString()
  validade?: string;
}
