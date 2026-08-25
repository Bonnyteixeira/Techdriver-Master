import { IsString, IsOptional, IsUUID, IsIn, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

// Prioridade do motorista fica restrita a Baixa/Média/Alta (subconjunto real
// de TicketPriority) — Urgente/Crítica ficam reservadas pra classificação
// interna da operação (Central de Atendimento), não pro autoatendimento.
export class CreateComplaintDto {
  @ApiProperty() @IsUUID() categoriaId: string;
  @ApiProperty() @IsString() @MaxLength(160) assunto: string;
  @ApiProperty() @IsString() descricao: string;
  @ApiPropertyOptional({ enum: ['BAIXA', 'MEDIA', 'ALTA'] }) @IsOptional() @IsIn(['BAIXA', 'MEDIA', 'ALTA']) prioridade?: 'BAIXA' | 'MEDIA' | 'ALTA';
  @ApiPropertyOptional({ type: [String] }) @IsOptional() anexos?: string[];
  // "Corrida Relacionada" (Fazer uma Reclamação) — opcional; quando vem,
  // o service confere posse (nunca confia sem checar) e marca
  // relacionadoTipo=CORRIDA em vez do fallback MOTORISTA/PASSAGEIRO.
  @ApiPropertyOptional() @IsOptional() @IsUUID() corridaId?: string;
}

export class AddComplaintMessageDto {
  @ApiProperty() @IsString() content: string;
  @ApiPropertyOptional() @IsOptional() @IsString() attachmentUrl?: string;
}
