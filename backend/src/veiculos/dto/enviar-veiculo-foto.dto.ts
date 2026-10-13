import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class EnviarVeiculoFotoDto {
  @ApiProperty({ description: 'Imagem como data URL (data:image/jpeg;base64,...) — JPG, PNG ou WEBP, até 3 MB' })
  @IsString()
  @MaxLength(4.5 * 1024 * 1024, { message: 'Imagem maior que 3 MB — reduza antes de enviar.' })
  dataUrl: string;

  @ApiPropertyOptional({ description: 'Nome original do arquivo (só exibição)' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  nome?: string;
}
