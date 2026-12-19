import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEmail, IsEnum, IsInt, IsNotEmpty,
  IsOptional, IsString, IsUUID, Matches, MinLength, ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';
import { CnhCategoria } from '../../motoristas/entities/motorista.entity';
import { AceiteTermoDto } from '../../legal-terms/dto/legal-terms.dto';

// Wizard de autocadastro do motorista (app mobile) — corpo único de
// POST /drivers/register, submetido no fim da Etapa 09 (Modalidade
// Operacional) com tudo coletado nas etapas anteriores. Mesmo raciocínio do
// CreateFranchiseOnboardingDto (master/dto/create-franchise-onboarding.dto.ts):
// um só corpo, persistido numa única transação (DriverRegistrationService).

export enum Sexo {
  MASCULINO = 'MASCULINO',
  FEMININO = 'FEMININO',
  PREFIRO_NAO_INFORMAR = 'PREFIRO_NAO_INFORMAR',
}

export enum TipoContaBancaria {
  CORRENTE = 'CORRENTE',
  POUPANCA = 'POUPANCA',
  PAGAMENTO = 'PAGAMENTO',
}

export enum TipoChavePix {
  CPF = 'CPF',
  TELEFONE = 'TELEFONE',
  EMAIL = 'EMAIL',
  ALEATORIA = 'ALEATORIA',
}

export class RegisterDriverVehicleDto {
  @ApiProperty() @IsNotEmpty() @IsString() marca: string;
  @ApiProperty() @IsNotEmpty() @IsString() modelo: string;
  @ApiProperty() @IsInt() ano: number;
  @ApiProperty() @IsNotEmpty() @IsString() cor: string;
  @ApiProperty() @IsNotEmpty() @IsString() placa: string;
  @ApiProperty({ description: 'ServiceCategory.id — categoria dinâmica do tenant (Etapa 03)' })
  @IsUUID()
  serviceCategoryId: string;
}

// F0-04 — fotos do veículo no autocadastro (opcional). Posições = as da
// plataforma (veiculos/fotos-posicoes.config.ts); FRONTAL é a principal.
export class RegisterDriverVehiclePhotoDto {
  @ApiProperty({ example: 'FRONTAL' }) @Matches(/^[A-Z][A-Z0-9_]{1,19}$/) tipo: string;
  @ApiProperty({ description: 'data:image/...;base64,...' }) @IsString() dataUrl: string;
}

export class RegisterDriverDocumentDto {
  @ApiProperty({ description: 'DriverDocumentType.id' }) @IsUUID() tipoDocumentoId: string;
  @ApiProperty() @IsNotEmpty() @IsString() arquivoNome: string;
  @ApiProperty() @IsSafeFileBase64() arquivoBase64: string;
}

export class RegisterDriverBankingDto {
  @ApiProperty() @IsNotEmpty() @IsString() bank: string;
  @ApiProperty() @IsNotEmpty() @IsString() agency: string;
  @ApiProperty() @IsNotEmpty() @IsString() account: string;
  @ApiProperty({ enum: TipoContaBancaria }) @IsEnum(TipoContaBancaria) accountType: TipoContaBancaria;
  @ApiProperty({ enum: TipoChavePix }) @IsEnum(TipoChavePix) pixKeyType: TipoChavePix;
  @ApiProperty() @IsNotEmpty() @IsString() pixKeyValue: string;
}

export class RegisterDriverDto {
  @ApiProperty() @IsNotEmpty() @IsString() tenantId: string;

  // ─── Etapa 02 — Dados pessoais ─────────────────────────────────────────
  @ApiProperty() @IsNotEmpty() @MinLength(3) @IsString() name: string;
  @ApiProperty() @IsEmail() email: string;
  @ApiProperty() @IsNotEmpty() @IsString() phone: string;

  // RN-038 — token devolvido por POST /public/phone-verification/verify
  // (telefone provado por OTP; uso único, consumido na transação do cadastro).
  @ApiProperty({ description: 'Token de telefone verificado (POST /public/phone-verification/verify)' })
  @IsNotEmpty() @IsString() phoneVerificationToken: string;
  // Checksum real validado em DriverRegistrationService (isValidCpf) — aqui só a forma.
  @ApiProperty() @IsNotEmpty() @IsString() cpf: string;
  @ApiProperty() @IsDateString() birthDate: string;
  @ApiProperty({ enum: Sexo }) @IsEnum(Sexo) sexo: Sexo;

  // RN-039 — CNH obrigatória no autocadastro. assertDriverEligibility exige
  // CNH para ativar o motorista, mas o wizard nunca a coletava: todo
  // autocadastro ficava travado em PENDENTE até a franquia digitar a CNH.
  // Formato aqui; validade (não vencida) e categoria × veículo no service.
  @ApiProperty({ description: 'Número de registro da CNH (11 dígitos)' })
  @Matches(/^\d{11}$/, { message: 'Número da CNH deve ter 11 dígitos' })
  cnhNumero: string;

  @ApiProperty({ enum: CnhCategoria }) @IsEnum(CnhCategoria, { message: 'Categoria da CNH inválida' }) cnhCategoria: CnhCategoria;

  @ApiProperty({ description: 'Validade da CNH (YYYY-MM-DD)' }) @IsDateString({}, { message: 'Validade da CNH inválida' }) cnhValidade: string;

  // Endereço (Etapa de Endereço) — OBRIGATÓRIO (decisão do dono, 2026-11-18;
  // mesma regra de RegisterPassengerDto/BR-PASS-002 revisada). País e
  // complemento seguem opcionais.
  @ApiProperty() @IsString() @Matches(/^\d{5}-?\d{3}$/, { message: 'CEP inválido' }) zipCode: string;
  @ApiPropertyOptional() @IsOptional() @IsString() country?: string;
  @ApiProperty() @IsString() @IsNotEmpty({ message: 'Endereço obrigatório' }) address: string;
  @ApiProperty() @IsString() @IsNotEmpty({ message: 'Número do endereço obrigatório' }) addressNumber: string;
  @ApiPropertyOptional() @IsOptional() @IsString() addressComplement?: string;
  @ApiProperty() @IsString() @IsNotEmpty({ message: 'Bairro obrigatório' }) neighborhood: string;
  @ApiProperty() @IsString() @IsNotEmpty({ message: 'Cidade obrigatória' }) city: string;
  @ApiProperty() @IsString() @IsNotEmpty({ message: 'Estado obrigatório' }) state: string;

  // ─── Etapa 01 — Foto de perfil ─────────────────────────────────────────
  @ApiPropertyOptional() @IsOptional() @IsSafeFileBase64() selfieBase64?: string;

  // ─── Etapa 03 — Veículo ─────────────────────────────────────────────────
  @ApiProperty({ type: RegisterDriverVehicleDto })
  @ValidateNested() @Type(() => RegisterDriverVehicleDto)
  vehicle: RegisterDriverVehicleDto;

  // ─── Etapa 04 — Documentos dinâmicos ────────────────────────────────────
  @ApiProperty({ type: [RegisterDriverDocumentDto] })
  @IsArray() @ValidateNested({ each: true }) @Type(() => RegisterDriverDocumentDto)
  documents: RegisterDriverDocumentDto[];

  @ApiPropertyOptional({ type: [RegisterDriverVehiclePhotoDto] })
  @IsOptional() @IsArray() @ArrayMaxSize(6) @ValidateNested({ each: true }) @Type(() => RegisterDriverVehiclePhotoDto)
  vehiclePhotos?: RegisterDriverVehiclePhotoDto[];

  // ─── Etapa 05 — Serviços Personalizados (opcional) ──────────────────────
  // CustomService.id (backend/src/custom-services) — catálogo 100% dinâmico
  // por tenant, sem serviço fixo/hardcoded. Nenhum selecionado é um estado
  // válido (motorista pode seguir sem oferecer nenhum serviço adicional).
  @ApiPropertyOptional({ type: [String], description: 'CustomService.id retornados por GET /drivers/registration/service-options' })
  @IsOptional() @IsArray() @IsUUID('4', { each: true })
  selectedServiceOptions?: string[];

  // ─── Etapa 06 — Dados bancários ──────────────────────────────────────────
  @ApiProperty({ type: RegisterDriverBankingDto })
  @ValidateNested() @Type(() => RegisterDriverBankingDto)
  banking: RegisterDriverBankingDto;

  // ─── Etapa 07 — Credenciais ──────────────────────────────────────────────
  // doc/SECURITY.md §6 (mesma política de CreateUserDto — qualquer conta com
  // login real segue a mesma régua, não existe um "tier" mais fraco pra motorista).
  @ApiProperty({ minLength: 12 })
  @IsNotEmpty({ message: 'Senha é obrigatória' })
  @MinLength(12, { message: 'Senha deve ter no mínimo 12 caracteres' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, {
    message: 'Senha deve conter: maiúscula, minúscula, número e símbolo',
  })
  password: string;

  // ─── Etapa 08 — Contrato de parceria ─────────────────────────────────────
  @ApiProperty({ description: 'Contract.id retornado por GET /drivers/registration/contract' })
  @IsUUID()
  contractId: string;

  @ApiProperty() @IsBoolean() contractAccepted: boolean;

  // P0-23 — "Autorizo o tratamento dos meus dados conforme a LGPD" (mesma
  // tela do contrato). Antes o app coletava o aceite e nunca o enviava: o
  // autocadastro do motorista criava a conta sem nenhum registro de
  // consentimento (só o cadastro pelo admin gravava). Obrigatório e `true`.
  @ApiProperty({ description: 'Aceite do tratamento de dados (LGPD) — obrigatório' }) @IsBoolean() lgpdAccepted: boolean;

  // RN-040 — versões dos documentos legais do motorista exibidos no app
  // (GET /public/legal-terms?publico=MOTORISTA). Versão defasada → 409.
  @ApiProperty({ type: [AceiteTermoDto] })
  @IsArray() @ValidateNested({ each: true }) @Type(() => AceiteTermoDto)
  termos: AceiteTermoDto[];

  // ─── Etapa 09 — Modalidade operacional ───────────────────────────────────
  @ApiProperty({ description: 'DriverBillingPlan.id — uma das modalidades habilitadas retornadas por GET /drivers/registration/billing-modalities' })
  @IsUUID()
  billingPlanId: string;

  // Centro de Indicações (opcional) — código de outro motorista já cadastrado
  // (Motorista.referralCode). Validado/consumido por ReferralsService depois
  // do commit da transação; um código inválido/de typo nunca bloqueia o
  // cadastro (ver DriverRegistrationService.register).
  @ApiPropertyOptional({ description: 'Código de indicação de outro motorista (Centro de Indicações), se o cadastro veio de um convite' })
  @IsOptional() @IsString() referralCode?: string;
}

// RN-075 / D8 — mesmo corpo do autocadastro, sem e-mail/senha/tenant (vêm da
// conta de passageiro autenticada). O token de OTP só é exigido se o
// telefone informado for diferente do já verificado na conta.
export class RegisterDriverExistingAccountDto extends OmitType(RegisterDriverDto, ['email', 'password', 'tenantId', 'phoneVerificationToken'] as const) {
  @ApiPropertyOptional() @IsOptional() @IsString() phoneVerificationToken?: string;
}

// "Completar cadastro" — motorista criado pelo PAINEL (login com senha
// temporária) preenche pelo app o que ficou faltando. Mesmo corpo do
// autocadastro, sem e-mail/senha/tenant (vêm da conta autenticada). O veículo
// é opcional SE a franquia já cadastrou um para ele; o OTP só é exigido se o
// telefone ainda não foi verificado na conta (ou se ele trocou o número).
export class CompletarCadastroMotoristaDto extends OmitType(RegisterDriverDto, ['email', 'password', 'tenantId', 'phoneVerificationToken', 'vehicle'] as const) {
  @ApiPropertyOptional() @IsOptional() @IsString() phoneVerificationToken?: string;

  @ApiPropertyOptional({ type: RegisterDriverVehicleDto, description: 'Omitir quando a franquia já cadastrou o veículo do motorista' })
  @IsOptional() @ValidateNested() @Type(() => RegisterDriverVehicleDto)
  vehicle?: RegisterDriverVehicleDto;
}
