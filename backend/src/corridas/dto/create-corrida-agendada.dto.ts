import { IsString, IsOptional, IsUUID, IsDateString } from 'class-validator';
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
}
