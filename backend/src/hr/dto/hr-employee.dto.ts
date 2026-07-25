import { IsString, IsOptional, IsUUID, IsEnum, IsObject, IsBoolean, IsEmail, IsDateString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { HrSexo, HrEstadoCivil, HrTipoVinculo, HrStatusFuncionario } from '../entities/hr-employee.entity';

export class CreateHrEmployeeDto {
  @ApiPropertyOptional() @IsOptional() @IsString() foto?: string | null;

  @ApiProperty() @IsString() @MaxLength(200) nome: string;
  @ApiProperty() @IsString() @MaxLength(20) cpf: string;
  @ApiPropertyOptional() @IsOptional() @IsString() rg?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() dataNascimento?: string | null;
  @ApiPropertyOptional({ enum: HrSexo }) @IsOptional() @IsEnum(HrSexo) sexo?: HrSexo | null;
  @ApiPropertyOptional({ enum: HrEstadoCivil }) @IsOptional() @IsEnum(HrEstadoCivil) estadoCivil?: HrEstadoCivil | null;

  @ApiProperty() @IsString() telefone: string;
  @ApiPropertyOptional() @IsOptional() @IsString() celular?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() whatsapp?: string;
  @ApiProperty() @IsEmail() email: string;

  @ApiPropertyOptional() @IsOptional() @IsString() cep?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() rua?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() numero?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() complemento?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() bairro?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cidade?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() estado?: string;

  @ApiProperty() @IsString() matricula: string;
  @ApiProperty() @IsDateString() dataAdmissao: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departamentoId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() funcaoId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() cargo?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() gestorResponsavelId?: string | null;
  @ApiPropertyOptional({ enum: HrTipoVinculo }) @IsOptional() @IsEnum(HrTipoVinculo) tipoVinculo?: HrTipoVinculo;
  @ApiPropertyOptional({ enum: HrStatusFuncionario }) @IsOptional() @IsEnum(HrStatusFuncionario) status?: HrStatusFuncionario;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() possuiAcesso?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsEmail() emailAcesso?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() login?: string;
  @ApiPropertyOptional({ description: 'TENANT_ADMIN | MANAGER | SUPPORT_ADMIN | FINANCIAL_ADMIN | AUDITOR_ADMIN | COLABORADOR' })
  @IsOptional() @IsString() perfilAcesso?: string;
  @ApiPropertyOptional({ description: 'Senha manual opcional — se ausente, uma senha temporária é gerada' })
  @IsOptional() @IsString() senhaManual?: string;

  @ApiPropertyOptional({ description: 'Árvore de permissões — { moduloId: { itemSlug: boolean } }' })
  @IsOptional() @IsObject() permissoes?: Record<string, Record<string, boolean>>;
}

export class UpdateHrEmployeeDto {
  @ApiPropertyOptional() @IsOptional() @IsString() foto?: string | null;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) cpf?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() rg?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() dataNascimento?: string | null;
  @ApiPropertyOptional({ enum: HrSexo }) @IsOptional() @IsEnum(HrSexo) sexo?: HrSexo | null;
  @ApiPropertyOptional({ enum: HrEstadoCivil }) @IsOptional() @IsEnum(HrEstadoCivil) estadoCivil?: HrEstadoCivil | null;

  @ApiPropertyOptional() @IsOptional() @IsString() telefone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() celular?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() whatsapp?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() cep?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() rua?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() numero?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() complemento?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() bairro?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cidade?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() estado?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() matricula?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() dataAdmissao?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departamentoId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() funcaoId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() cargo?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() gestorResponsavelId?: string | null;
  @ApiPropertyOptional({ enum: HrTipoVinculo }) @IsOptional() @IsEnum(HrTipoVinculo) tipoVinculo?: HrTipoVinculo;
  @ApiPropertyOptional({ enum: HrStatusFuncionario }) @IsOptional() @IsEnum(HrStatusFuncionario) status?: HrStatusFuncionario;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() possuiAcesso?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsEmail() emailAcesso?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() login?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() perfilAcesso?: string;

  @ApiPropertyOptional() @IsOptional() @IsObject() permissoes?: Record<string, Record<string, boolean>>;
}
