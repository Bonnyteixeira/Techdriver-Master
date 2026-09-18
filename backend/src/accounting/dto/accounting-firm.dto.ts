import { IsString, IsOptional, IsEnum, IsObject, IsBoolean, IsEmail, IsDateString, IsIn, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountingFirmStatus } from '../entities/accounting-firm.entity';

export class CreateAccountingFirmDto {
  @ApiProperty() @IsString() @MaxLength(200) razaoSocial: string;
  @ApiProperty() @IsString() @MaxLength(200) nomeFantasia: string;
  @ApiProperty() @IsString() @MaxLength(20) cnpj: string;
  @ApiPropertyOptional() @IsOptional() @IsString() inscricaoEstadual?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() inscricaoMunicipal?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() dataFundacao?: string | null;

  @ApiProperty() @IsString() telefoneComercial: string;
  @ApiProperty() @IsString() whatsapp: string;
  @ApiProperty() @IsEmail() emailPrincipal: string;

  @ApiPropertyOptional() @IsOptional() @IsString() cep?: string;
  @ApiProperty() @IsString() logradouro: string;
  @ApiProperty() @IsString() numero: string;
  @ApiPropertyOptional() @IsOptional() @IsString() complemento?: string;
  @ApiProperty() @IsString() bairro: string;
  @ApiProperty() @IsString() cidade: string;
  @ApiProperty() @IsString() estado: string;

  @ApiProperty() @IsString() responsavelNome: string;
  @ApiProperty() @IsString() responsavelCpf: string;
  @ApiProperty() @IsString() responsavelCrc: string;
  @ApiProperty() @IsString() responsavelTelefone: string;
  @ApiProperty() @IsString() responsavelWhatsapp: string;
  @ApiProperty() @IsEmail() responsavelEmail: string;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() possuiAcesso?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsEmail() emailAcesso?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() login?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['CONTADOR','ANALISTA_CONTABIL','AUXILIAR_CONTABIL']) perfilAcesso?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() senhaManual?: string;

  @ApiPropertyOptional() @IsOptional() @IsObject() permissoes?: Record<string, Record<string, boolean>>;
  @ApiPropertyOptional({ enum: AccountingFirmStatus }) @IsOptional() @IsEnum(AccountingFirmStatus) status?: AccountingFirmStatus;
}

export class UpdateAccountingFirmDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) razaoSocial?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) nomeFantasia?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) cnpj?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() inscricaoEstadual?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() inscricaoMunicipal?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() dataFundacao?: string | null;

  @ApiPropertyOptional() @IsOptional() @IsString() telefoneComercial?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() whatsapp?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() emailPrincipal?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() cep?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() logradouro?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() numero?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() complemento?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() bairro?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cidade?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() estado?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() responsavelNome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() responsavelCpf?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() responsavelCrc?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() responsavelTelefone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() responsavelWhatsapp?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() responsavelEmail?: string;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() possuiAcesso?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsEmail() emailAcesso?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() login?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['CONTADOR','ANALISTA_CONTABIL','AUXILIAR_CONTABIL']) perfilAcesso?: string;

  @ApiPropertyOptional() @IsOptional() @IsObject() permissoes?: Record<string, Record<string, boolean>>;
  @ApiPropertyOptional({ enum: AccountingFirmStatus }) @IsOptional() @IsEnum(AccountingFirmStatus) status?: AccountingFirmStatus;
}
