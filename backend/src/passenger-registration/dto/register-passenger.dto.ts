import { Type } from 'class-transformer';
import {
  IsArray, IsBoolean, IsDateString, IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, Matches, MinLength, ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';
import { PixKeyType } from '../../security/entities/passenger-pix-key.entity';
import { AceiteTermoDto } from '../../legal-terms/dto/legal-terms.dto';

// Onboarding do passageiro (app mobile, 6 etapas) — corpo único de
// POST /passengers/register, submetido no fim da Etapa 05 (Termos e
// Consentimentos) com tudo coletado nas etapas anteriores. Mesmo raciocínio
// de RegisterDriverDto (driver-registration/dto/register-driver.dto.ts): um
// só corpo, persistido numa única transação (PassengerRegistrationService).

export class RegisterPassengerEmergencyContactDto {
  @ApiProperty() @IsNotEmpty() @IsString() nome: string;
  @ApiProperty() @IsNotEmpty() @IsString() parentesco: string;
  @ApiProperty() @IsNotEmpty() @IsString() telefone: string;
}

// BR-PASS-009 — os 4 primeiros precisam ser `true` (validado no service, não
// aqui, pra devolver uma mensagem específica de qual documento falta em vez
// de um 400 genérico de DTO). `marketing` é sempre opcional (BR-PASS-010).
export class RegisterPassengerConsentsDto {
  @ApiProperty() @IsBoolean() termosUso: boolean;
  @ApiProperty() @IsBoolean() politicaPrivacidade: boolean;
  @ApiProperty() @IsBoolean() lgpd: boolean;
  @ApiProperty() @IsBoolean() regrasUso: boolean;
  @ApiProperty() @IsBoolean() marketing: boolean;
}

// BR-PASS-011 — Etapa 05 do wizard. `aceitaDinheiro` é sempre um boolean
// consciente (default true na UI, mas obrigatório aqui — mesma régua de
// `biometricOptIn`). Pix é só para reembolso/estorno/cashback, nunca para
// pagar corrida — os dois campos são opcionais e devem vir juntos ou
// nenhum dos dois (validado no service, mesma régua de `consents`).
export class RegisterPassengerPaymentPreferencesDto {
  @ApiProperty() @IsBoolean() aceitaDinheiro: boolean;
  @ApiPropertyOptional({ enum: PixKeyType }) @IsOptional() @IsEnum(PixKeyType) pixKeyType?: PixKeyType;
  @ApiPropertyOptional() @IsOptional() @IsString() pixKeyValue?: string;
}

export class RegisterPassengerDto {
  @ApiProperty() @IsNotEmpty() @IsString() tenantId: string;

  // ─── Etapa 02 — Dados pessoais ─────────────────────────────────────────
  @ApiProperty() @IsNotEmpty() @MinLength(2) @IsString() name: string;
  @ApiProperty() @IsNotEmpty() @IsString() lastName: string;
  @ApiProperty() @IsEmail() email: string;
  @ApiProperty() @IsNotEmpty() @IsString() phone: string;

  // RN-038 — token devolvido por POST /public/phone-verification/verify
  // (telefone provado por OTP; uso único, consumido na transação do cadastro).
  @ApiProperty({ description: 'Token de telefone verificado (POST /public/phone-verification/verify)' })
  @IsNotEmpty() @IsString() phoneVerificationToken: string;
  // Checksum real validado em PassengerRegistrationService (isValidCpf) — aqui só a forma.
  @ApiProperty() @IsNotEmpty() @IsString() cpf: string;
  @ApiProperty() @IsDateString() birthDate: string;

  // Endereço — OBRIGATÓRIO (BR-PASS-002 revisada em 2026-11-18, decisão do
  // dono; antes era opcional e a etapa podia ser pulada no app). País e
  // complemento seguem opcionais.
  @ApiProperty() @IsString() @Matches(/^\d{5}-?\d{3}$/, { message: 'CEP inválido' }) zipCode: string;
  @ApiPropertyOptional() @IsOptional() @IsString() country?: string;
  @ApiProperty() @IsString() @IsNotEmpty({ message: 'Endereço obrigatório' }) address: string;
  @ApiProperty() @IsString() @IsNotEmpty({ message: 'Número do endereço obrigatório' }) addressNumber: string;
  @ApiPropertyOptional() @IsOptional() @IsString() addressComplement?: string;
  @ApiProperty() @IsString() @IsNotEmpty({ message: 'Bairro obrigatório' }) neighborhood: string;
  @ApiProperty() @IsString() @IsNotEmpty({ message: 'Cidade obrigatória' }) city: string;
  @ApiProperty() @IsString() @IsNotEmpty({ message: 'Estado obrigatório' }) state: string;

  // ─── Etapa 01 — Verificação de identidade ───────────────────────────────
  @ApiPropertyOptional() @IsOptional() @IsSafeFileBase64() selfieBase64?: string;

  // ─── Etapa 03 — Credenciais e Segurança ─────────────────────────────────
  // Mesma política de RegisterDriverDto/CreateUserDto (doc/SECURITY.md §6) —
  // qualquer conta com login real segue a mesma régua.
  @ApiProperty({ minLength: 12 })
  @IsNotEmpty({ message: 'Senha é obrigatória' })
  @MinLength(12, { message: 'Senha deve ter no mínimo 12 caracteres' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, {
    message: 'Senha deve conter: maiúscula, minúscula, número e símbolo',
  })
  password: string;

  @ApiProperty() @IsBoolean() biometricOptIn: boolean;

  // ─── Etapa 04 — Contato de Emergência (opcional, BR-PASS-008) ───────────
  @ApiPropertyOptional({ type: RegisterPassengerEmergencyContactDto })
  @IsOptional() @ValidateNested() @Type(() => RegisterPassengerEmergencyContactDto)
  emergencyContact?: RegisterPassengerEmergencyContactDto;

  // ─── Etapa 05 — Métodos de Pagamento (BR-PASS-011) ──────────────────────
  // Cartão tokenizado NÃO entra aqui de propósito — dados de cartão nunca
  // passam pelo endpoint público de cadastro. O cartão é salvo depois, já
  // autenticado, via POST /passengers/me/cards (PassengerPaymentMethodsModule),
  // chamado pela tela de Conclusão assim que a sessão real existe.
  @ApiProperty({ type: RegisterPassengerPaymentPreferencesDto })
  @ValidateNested() @Type(() => RegisterPassengerPaymentPreferencesDto)
  paymentPreferences: RegisterPassengerPaymentPreferencesDto;

  // ─── Etapa 06 — Termos e Consentimentos ─────────────────────────────────
  @ApiProperty({ type: RegisterPassengerConsentsDto })
  @ValidateNested() @Type(() => RegisterPassengerConsentsDto)
  consents: RegisterPassengerConsentsDto;

  // RN-040 / F0-10 — versões dos documentos legais exibidos ao passageiro
  // (GET /public/legal-terms?publico=PASSAGEIRO). Antes o texto era fixo no
  // app e a versão gravada sempre '1.0'. Versão defasada → 409.
  @ApiProperty({ type: [AceiteTermoDto] })
  @IsArray() @ValidateNested({ each: true }) @Type(() => AceiteTermoDto)
  termos: AceiteTermoDto[];

  // Centro de Indicações (opcional) — mesmo raciocínio de RegisterDriverDto.referralCode.
  @ApiPropertyOptional() @IsOptional() @IsString() referralCode?: string;
}

// "Completar cadastro" — passageiro criado pelo PAINEL (login com senha
// temporária) preenche pelo app o que ficou faltando. Sem e-mail/senha/tenant
// (vêm da conta autenticada) e sem termos (o app já exige o aceite dos termos
// vigentes logo após o login — TermsReconsentScreen). O OTP só é exigido se o
// telefone ainda não foi verificado na conta (ou se ele trocou o número).
export class CompletarCadastroPassageiroDto {
  @ApiProperty() @IsNotEmpty() @MinLength(2) @IsString() name: string;
  @ApiProperty() @IsNotEmpty() @IsString() lastName: string;
  @ApiProperty() @IsNotEmpty() @IsString() phone: string;
  @ApiPropertyOptional() @IsOptional() @IsString() phoneVerificationToken?: string;
  @ApiProperty() @IsNotEmpty() @IsString() cpf: string;
  @ApiProperty() @IsDateString() birthDate: string;
  @ApiProperty() @IsString() @Matches(/^\d{5}-?\d{3}$/, { message: 'CEP inválido' }) zipCode: string;
  @ApiPropertyOptional() @IsOptional() @IsString() country?: string;
  @ApiProperty() @IsString() @IsNotEmpty({ message: 'Endereço obrigatório' }) address: string;
  @ApiProperty() @IsString() @IsNotEmpty({ message: 'Número do endereço obrigatório' }) addressNumber: string;
  @ApiPropertyOptional() @IsOptional() @IsString() addressComplement?: string;
  @ApiProperty() @IsString() @IsNotEmpty({ message: 'Bairro obrigatório' }) neighborhood: string;
  @ApiProperty() @IsString() @IsNotEmpty({ message: 'Cidade obrigatória' }) city: string;
  @ApiProperty() @IsString() @IsNotEmpty({ message: 'Estado obrigatório' }) state: string;
  @ApiPropertyOptional() @IsOptional() @IsSafeFileBase64() selfieBase64?: string;
  @ApiPropertyOptional({ type: RegisterPassengerEmergencyContactDto })
  @IsOptional() @ValidateNested() @Type(() => RegisterPassengerEmergencyContactDto)
  emergencyContact?: RegisterPassengerEmergencyContactDto;
}