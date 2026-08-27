import { IsEmail, IsString, Length, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

// "Meu Perfil" (app passageiro) — BR-PERFIL-004: passo 1 da troca de telefone.
// O código de confirmação vai por e-mail (ver PassageirosService.requestPhoneChange).
export class RequestPhoneChangeDto {
  @ApiProperty() @IsString() @MaxLength(20) newPhone: string;
}

// BR-PERFIL-005: passo 1 da troca de e-mail — o código vai para o e-mail NOVO
// (prova de posse), nunca para o antigo.
export class RequestEmailChangeDto {
  @ApiProperty() @IsEmail() newEmail: string;
}

// Passo 2, comum aos dois fluxos — código de 6 dígitos enviado por e-mail.
export class ConfirmOtpDto {
  @ApiProperty() @IsString() @Length(6, 6) code: string;
}
