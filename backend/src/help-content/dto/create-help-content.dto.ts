import { IsString, IsOptional, IsEnum, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { HELP_CONTENT_STATUSES, HelpContentStatus } from '../entities/help-content.entity';

export class CreateHelpContentDto {
  @ApiProperty({ description: 'Código único usado pelo componente <GlobalHelp helpKey="..." />' })
  @IsString()
  @MaxLength(120)
  codigo: string;

  @ApiProperty()
  @IsString()
  modulo: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  subpagina?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  campo?: string;

  @ApiProperty()
  @IsString()
  titulo: string;

  @ApiProperty()
  @IsString()
  descricao: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  exemplo?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  impacto?: string;

  @ApiProperty({ required: false, description: 'Exibido como "Recomendação" no tooltip' })
  @IsOptional()
  @IsString()
  boasPraticas?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  observacoes?: string;

  @ApiProperty({ required: false, enum: HELP_CONTENT_STATUSES })
  @IsOptional()
  @IsEnum(HELP_CONTENT_STATUSES)
  status?: HelpContentStatus;
}
