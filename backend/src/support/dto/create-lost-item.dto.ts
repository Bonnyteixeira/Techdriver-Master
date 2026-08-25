import { IsString, IsUUID, IsOptional, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

// "Objetos Perdidos" (app passageiro) — corrida é sempre obrigatória aqui
// (diferente de "Fazer uma Reclamação", onde é opcional): não existe objeto
// esquecido "sem corrida", só faz sentido reportar em cima de uma viagem
// real do próprio passageiro (o service confere posse, nunca confia sem
// checar).
export class CreateLostItemDto {
  @ApiProperty() @IsUUID() categoriaId: string;
  @ApiProperty() @IsUUID() corridaId: string;
  @ApiProperty() @IsString() @MaxLength(2000) descricao: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() anexos?: string[];
}
