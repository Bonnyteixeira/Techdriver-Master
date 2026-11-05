import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';

// COMP-F8-01 — mensagem do chat com o suporte (app passageiro/motorista).
export class SupportChatMessageDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(2000) content: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsSafeFileBase64({ message: 'Anexo inválido — apenas PDF, JPG e PNG são permitidos, até 10MB' })
  attachmentUrl?: string;
}
