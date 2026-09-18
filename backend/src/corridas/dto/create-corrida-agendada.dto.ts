import { IsString, IsOptional, IsUUID, IsDateString, IsArray } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateCorridaAgendadaDto {
  @ApiProperty()
  @IsUUID()
  tenantId: string;

  @ApiProperty()
  @IsUUID()
  passageiroId: string;

  @ApiProperty()
  @IsDateString()
  data: string;

  @ApiProperty()
  @IsString()
  hora: string;

  @ApiProperty()
  @IsString()
  origem: string;

  @ApiProperty()
  @IsString()
  destino: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  categoria?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  motoristaId?: string;

  // Missão Enterprise Gold (achado C2 — Regras Operacionais,
  // `permitirAgendamento`) — validado contra `config.regras.permitirAgendamento`
  // na criação do agendamento (CorridasAgendadasService.create) e repassado
  // pra Corrida real quando o scheduler disparar (dispatch()).
  @ApiPropertyOptional({ type: [String], description: 'CustomService.id dos Serviços Personalizados a agendar junto' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  serviceOptionIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  observacao?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  anexos?: string[];
}
