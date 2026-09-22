import { IsString, IsOptional, IsUUID, IsIn, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';

// Prioridade do motorista fica restrita a Baixa/Média/Alta (subconjunto real
// de TicketPriority) — Urgente/Crítica ficam reservadas pra classificação
// interna da operação (Central de Atendimento), não pro autoatendimento.
export class CreateComplaintDto {
  @ApiProperty() @IsUUID() categoriaId: string;
  @ApiProperty() @IsString() @MaxLength(160) assunto: string;
  @ApiProperty() @IsString() descricao: string;
  @ApiPropertyOptional({ enum: ['BAIXA', 'MEDIA', 'ALTA'] }) @IsOptional() @IsIn(['BAIXA', 'MEDIA', 'ALTA']) prioridade?: 'BAIXA' | 'MEDIA' | 'ALTA';
  // AUDITORIA ENTERPRISE — Analytics/AI/Comunicação (achado real): sem
  // validação nenhuma (nem magic-bytes, nem antivírus, nem tamanho) antes
  // desta correção — mesmo motor de comunicados/notification-campaigns,
  // nunca espelhado aqui. Endpoint self-service (DRIVER/PASSENGER).
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsSafeFileBase64({ each: true, message: 'Anexo inválido — apenas PDF, JPG e PNG são permitidos, até 10MB' })
  anexos?: string[];
  // "Corrida Relacionada" (Fazer uma Reclamação) — opcional; quando vem,
  // o service confere posse (nunca confia sem checar) e marca
  // relacionadoTipo=CORRIDA em vez do fallback MOTORISTA/PASSAGEIRO.
  @ApiPropertyOptional() @IsOptional() @IsUUID() corridaId?: string;
}

export class AddComplaintMessageDto {
  @ApiProperty() @IsString() content: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsSafeFileBase64({ message: 'Anexo inválido — apenas PDF, JPG e PNG são permitidos, até 10MB' })
  attachmentUrl?: string;
}
