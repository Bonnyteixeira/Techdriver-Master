import { IsEnum, IsOptional, IsString, IsUUID, IsDateString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DisciplinaryActionType } from '../entities/driver-disciplinary-action.entity';

export class CreateDisciplinaryActionDto {
  @ApiProperty()
  @IsUUID()
  motoristaId: string;

  @ApiProperty({ enum: DisciplinaryActionType })
  @IsEnum(DisciplinaryActionType)
  tipo: DisciplinaryActionType;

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
