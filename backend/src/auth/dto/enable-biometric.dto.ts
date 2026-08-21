import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class EnableBiometricDto {
  @ApiProperty({ description: 'Identificador estável do aparelho, gerado e persistido pelo app mobile' })
  @IsString()
  @IsNotEmpty()
  deviceId: string;

  // Só usados para enriquecer o evento SIEM (metadata) exibido em
  // "Dispositivos Conectados" (Central de Segurança) — nunca persistidos em
  // coluna própria, não são necessários pra nenhuma checagem de segurança.
  @ApiPropertyOptional({ example: 'Samsung Galaxy S24' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  deviceModel?: string;

  @ApiPropertyOptional({ example: 'Android 14' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  platform?: string;
}
