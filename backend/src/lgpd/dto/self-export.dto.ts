import { IsString, IsUUID, Length, Matches, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

// Autoatendimento de portabilidade (LGPD art. 18, V). userId nunca vem do
// corpo — sempre do JWT.
export class IniciarExportDto {
  @ApiProperty({ description: 'Senha atual da conta (reautenticação)' })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  password: string;
}

export class ConfirmarExportDto {
  @ApiProperty({ description: 'Id devolvido por POST /lgpd/me/export/challenge' })
  @IsUUID()
  challengeId: string;

  @ApiProperty({ description: 'Código TOTP (conta com MFA) ou código de 6 dígitos enviado por e-mail' })
  @IsString()
  @Length(6, 6)
  @Matches(/^\d{6}$/)
  codigo: string;
}
