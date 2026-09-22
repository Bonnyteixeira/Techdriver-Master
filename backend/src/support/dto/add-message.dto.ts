import { IsString, IsBoolean, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';

export class AddTicketMessageDto {
  @ApiProperty()
  @IsString()
  content: string;

  @ApiProperty({ required: false, default: false, description: 'Mensagem interna (só visível para suporte)' })
  @IsOptional()
  @IsBoolean()
  isInternal?: boolean;

  // AUDITORIA ENTERPRISE — Analytics/AI/Comunicação (achado real): sem
  // validação nenhuma antes desta correção — qualquer papel com acesso a
  // Central de Suporte (incluindo FRANCHISEE/TENANT_ADMIN/MANAGER) conseguia
  // anexar qualquer conteúdo a uma mensagem de ticket, servido depois pra
  // quem mais participa da conversa. Mesmo motor de comunicados/chat.
  @ApiProperty({ required: false })
  @IsOptional()
  @IsSafeFileBase64({ message: 'Anexo inválido — apenas PDF, JPG e PNG são permitidos, até 10MB' })
  attachmentUrl?: string;
}
