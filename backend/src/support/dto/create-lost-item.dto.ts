import { IsString, IsUUID, IsOptional, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';

// "Objetos Perdidos" (app passageiro) — corrida é sempre obrigatória aqui
// (diferente de "Fazer uma Reclamação", onde é opcional): não existe objeto
// esquecido "sem corrida", só faz sentido reportar em cima de uma viagem
// real do próprio passageiro (o service confere posse, nunca confia sem
// checar).
export class CreateLostItemDto {
  @ApiProperty() @IsUUID() categoriaId: string;
  @ApiProperty() @IsUUID() corridaId: string;
  @ApiProperty() @IsString() @MaxLength(2000) descricao: string;
  // AUDITORIA ENTERPRISE — Analytics/AI/Comunicação (achado real): mesmo gap
  // de create-complaint.dto.ts — sem magic-bytes/antivírus/limite antes desta
  // correção, endpoint self-service (PASSENGER).
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsSafeFileBase64({ each: true, message: 'Anexo inválido — apenas PDF, JPG e PNG são permitidos, até 10MB' })
  anexos?: string[];
}
