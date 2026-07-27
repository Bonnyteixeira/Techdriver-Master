import { PartialType } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CreateCorridaAgendadaDto } from './create-corrida-agendada.dto';
import { StatusAgendamento } from '../entities/corrida-agendada.entity';

export class UpdateCorridaAgendadaDto extends PartialType(CreateCorridaAgendadaDto) {
  @ApiPropertyOptional({ enum: StatusAgendamento })
  @IsOptional()
  @IsEnum(StatusAgendamento)
  status?: StatusAgendamento;
}
