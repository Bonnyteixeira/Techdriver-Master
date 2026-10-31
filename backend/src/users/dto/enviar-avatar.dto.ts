import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class EnviarAvatarDto {
  // 2 MB em base64 ≈ 2,8 MB de texto; o limite real (bytes) é conferido no serviço.
  @ApiProperty({ description: 'Foto como data URL (data:image/png;base64,...) — PNG, JPG ou WEBP, até 2 MB' })
  @IsString() @MaxLength(3 * 1024 * 1024, { message: 'Imagem maior que 2 MB — reduza antes de enviar.' })
  dataUrl: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(200)
  nome?: string;
}
