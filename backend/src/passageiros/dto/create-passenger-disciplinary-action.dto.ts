import { IsEnum, IsOptional, IsString, IsUUID, IsDateString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PassengerDisciplinaryActionType } from '../entities/passenger-disciplinary-action.entity';

export class CreatePassengerDisciplinaryActionDto {
  @ApiProperty()
  @IsUUID()
  passageiroId: string;

  @ApiProperty({ enum: PassengerDisciplinaryActionType })
  @IsEnum(PassengerDisciplinaryActionType)
  tipo: PassengerDisciplinaryActionType;

  @ApiProperty()
  @IsString()
  motivo: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  observacoes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dataInicial?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dataFinal?: string;
}
