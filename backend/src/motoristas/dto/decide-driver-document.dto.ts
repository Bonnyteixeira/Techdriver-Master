import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class DecideDriverDocumentDto {
  @ApiProperty({ enum: ['APROVADO', 'REPROVADO'] })
  @IsEnum(['APROVADO', 'REPROVADO'])
  status: 'APROVADO' | 'REPROVADO';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  motivoReprovacao?: string;
}
