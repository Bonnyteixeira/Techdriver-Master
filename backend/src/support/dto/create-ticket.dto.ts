import { IsString, IsEnum, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { TicketCategory, TicketPriority, TicketTipo, RelacionadoTipo } from '../entities/support-ticket.entity';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';

export class CreateTicketDto {
  @ApiProperty({ example: 'Problema no processamento de pagamento' })
  @IsString()
  subject: string;

  @ApiProperty({ example: 'Desde ontem as cobranças via PIX estão falhando...' })
  @IsString()
  description: string;

  @ApiProperty({ enum: TicketCategory, default: TicketCategory.OPERACIONAL })
  @IsOptional()
  @IsEnum(TicketCategory)
  category?: TicketCategory;

  @ApiProperty({ enum: TicketPriority, default: TicketPriority.MEDIA })
  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @ApiProperty({ enum: TicketTipo, default: TicketTipo.CHAMADO, required: false })
  @IsOptional()
  @IsEnum(TicketTipo)
  tipo?: TicketTipo;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  subcategoria?: string;

  @ApiProperty({ enum: RelacionadoTipo, required: false })
  @IsOptional()
  @IsEnum(RelacionadoTipo)
  relacionadoTipo?: RelacionadoTipo;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  relacionadoId?: string;

  // AUDITORIA ENTERPRISE — Analytics/AI/Comunicação (achado real): campo
  // aceitava qualquer string como anexo (sem magic-bytes, sem antivírus, sem
  // limite de tamanho) — mesma classe de bug já corrigida em
  // comunicados/notification-campaigns, nunca espelhada aqui. `each: true`
  // aplica o mesmo validador (PDF/JPG/PNG real + ClamAV, fail-closed em
  // produção) a cada item do array.
  @ApiProperty({ type: [String], required: false, description: 'Data URIs dos anexos da abertura' })
  @IsOptional()
  @IsSafeFileBase64({ each: true, message: 'Anexo inválido — apenas PDF, JPG e PNG são permitidos, até 10MB' })
  anexos?: string[];
}
