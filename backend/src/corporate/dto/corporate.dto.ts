import { IsString, IsOptional, IsEnum, IsNumber, IsBoolean, IsUUID, IsArray, IsDateString, IsIn, Min } from 'class-validator';
import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { CorporateCompanyStatus, CorporatePaymentMethod } from '../entities/corporate-company.entity';
import { CorporateContractStatus } from '../entities/corporate-contract.entity';
import { CorporateStatusItem } from '../entities/corporate-cost-center.entity';
import { CorporateRequestType } from '../entities/corporate-ride-request.entity';

// DTOs propositalmente permissivos (a maioria opcional) — mesma filosofia de
// custom-service.dto.ts: são telas de cadastro cheias de campos de endereço/
// contato que não têm regra de negócio própria, só persistência.

export class CompanyDto {
  @ApiProperty() @IsString() razaoSocial: string;
  @ApiProperty() @IsString() nomeFantasia: string;
  @ApiProperty() @IsString() cnpj: string;
  @ApiPropertyOptional() @IsOptional() @IsString() inscricaoEstadual?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() inscricaoMunicipal?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() responsavel?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cargo?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() ddd?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() telefone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() whatsapp?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cep?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() endereco?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() numero?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() complemento?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() bairro?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cidade?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() estado?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) limiteCredito?: number;
  @ApiPropertyOptional({ enum: CorporatePaymentMethod }) @IsOptional() @IsEnum(CorporatePaymentMethod) formaPagamento?: CorporatePaymentMethod;
  @ApiPropertyOptional() @IsOptional() @IsNumber() diaFechamento?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() diaVencimento?: number;
  @ApiPropertyOptional({ enum: CorporateCompanyStatus }) @IsOptional() @IsEnum(CorporateCompanyStatus) status?: CorporateCompanyStatus;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() portalAtivo?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() portalEmail?: string;
}

export class ContractDto {
  @ApiProperty() @IsUUID() empresaId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() numero?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() dataInicial?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() dataFinal?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) valorContratado?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() observacoes?: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() arquivos?: string[];
  @ApiPropertyOptional({ enum: CorporateContractStatus }) @IsOptional() @IsEnum(CorporateContractStatus) status?: CorporateContractStatus;
}

export class CostCenterDto {
  @ApiProperty() @IsUUID() empresaId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() codigo?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() gestor?: string;
  @ApiPropertyOptional({ enum: CorporateStatusItem }) @IsOptional() @IsEnum(CorporateStatusItem) status?: CorporateStatusItem;
}

export class EmployeeDto {
  @ApiProperty() @IsUUID() empresaId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() centroCustoId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cpf?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() telefone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cargo?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() departamento?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) limiteValorDiario?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) limiteValorMensal?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) limiteQtdCorridas?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() horarioInicio?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() horarioFim?: string;
  @ApiPropertyOptional({ enum: CorporateStatusItem }) @IsOptional() @IsEnum(CorporateStatusItem) status?: CorporateStatusItem;
}

export class UsageRuleDto {
  @ApiProperty() permissoes: Record<string, boolean>;
  @ApiProperty() restricoes: Record<string, unknown>;
}

export class RideRequestDto {
  @ApiProperty() @IsUUID() empresaId: string;
  @ApiProperty() @IsUUID() funcionarioId: string;
  @ApiProperty({ enum: CorporateRequestType }) @IsEnum(CorporateRequestType) tipo: CorporateRequestType;
  // GATE 8 — a coluna é NOT NULL; DTO deixa de aceitar sem esses campos.
  @ApiProperty() @IsString() origem: string;
  @ApiProperty() @IsString() destino: string;
  @ApiProperty() @IsDateString() dataHora: string;
  @ApiPropertyOptional() @IsOptional() @IsString() paraTerceiroNome?: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() diasRecorrencia?: number[];
}

export class RideDto {
  @ApiProperty() @IsUUID() empresaId: string;
  @ApiProperty() @IsUUID() funcionarioId: string;
  // GATE 8 — colunas NOT NULL.
  @ApiProperty() @IsDateString() data: string;
  @ApiProperty() @IsString() origem: string;
  @ApiProperty() @IsString() destino: string;
  @ApiPropertyOptional() @IsOptional() @IsString() categoria?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) valor?: number;
  @ApiPropertyOptional() @IsOptional() @IsUUID() centroCustoId?: string;
}

export class InvoiceDto {
  @ApiProperty() @IsUUID() empresaId: string;
  @ApiProperty() @IsDateString() periodoInicio: string;
  @ApiProperty() @IsDateString() periodoFim: string;
  @ApiPropertyOptional({ enum: ['MENSAL', 'QUINZENAL', 'SEMANAL'] })
  @IsOptional() @IsIn(['MENSAL', 'QUINZENAL', 'SEMANAL']) tipoFechamento?: string;
  // GATE 8 — `valor` NÃO é aceito do cliente: é derivado das corridas do período.
}

export class ChangeStatusDto {
  @ApiProperty() @IsString() status: string;
}
