import { IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';

// GATE 9 — DTOs reais do catálogo do Marketplace. Antes: @Body() dto: any (zero
// validação → mass assignment de tenant_id/status/numero/valor). Nenhum destes
// aceita `tenantId`, `status`, `id`, `numero`, `valorGerado` do cliente.

const STATUS = ['ATIVO', 'INATIVO'];

class BaseItemDto {
  @IsString() @MaxLength(200) nome: string;
  @IsOptional() @IsString() @MaxLength(120) categoria?: string;
  @IsOptional() @IsString() @MaxLength(4000) descricao?: string;
  @IsOptional() @IsIn(STATUS) status?: string;
}

export class ProductDto extends BaseItemDto {
  @IsOptional() @IsString() @MaxLength(60) sku?: string;
  @IsOptional() @IsString() @MaxLength(120) subcategoria?: string;
  @IsOptional() @IsString() @MaxLength(160) fornecedor?: string;
  @IsOptional() @IsString() @MaxLength(120) marca?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) preco?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) precoPromocional?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) comissaoPercentual?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) valorCusto?: number;
  @IsOptional() @IsInt() @Min(0) quantidade?: number;
  @IsOptional() @IsInt() @Min(0) estoqueMinimo?: number;
  @IsOptional() @IsString() imagemPrincipal?: string;
  @IsOptional() @IsArray() galeria?: string[];
  @IsOptional() @IsObject() disponibilidade?: Record<string, string>;
}

export class ServiceDto extends BaseItemDto {
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) valor?: number;
  @IsOptional() @IsInt() @Min(0) tempoMedioMinutos?: number;
  @IsOptional() @IsString() @MaxLength(160) fornecedor?: string;
  @IsOptional() @IsString() @MaxLength(160) contato?: string;
}

export class BenefitDto {
  @IsString() @MaxLength(200) nome: string;
  @IsOptional() @IsUUID() parceiroId?: string;
  @IsOptional() @IsString() @MaxLength(200) parceiroNome?: string;
  @IsOptional() @IsString() @MaxLength(4000) descricao?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) percentualDesconto?: number;
  @IsOptional() @IsArray() publico?: string[];
  @IsOptional() @IsString() @MaxLength(4000) regras?: string;
  @IsOptional() @IsDateString() validade?: string;
  @IsOptional() @IsIn(STATUS) status?: string;
}

export class AgreementDto {
  @IsString() @MaxLength(200) nome: string;
  @IsIn(['EMPRESA', 'UNIVERSIDADE', 'ESCOLA', 'HOSPITAL', 'HOTEL', 'EVENTO', 'CLUBE', 'ASSOCIACAO']) tipo: string;
  @IsOptional() @IsString() @MaxLength(20) cnpj?: string;
  @IsOptional() @IsString() @MaxLength(160) responsavel?: string;
  @IsOptional() @IsString() @MaxLength(30) telefone?: string;
  @IsOptional() @IsString() @MaxLength(160) email?: string;
  @IsOptional() @IsString() @MaxLength(4000) condicoesComerciais?: string;
  @IsOptional() @IsDateString() validade?: string;
  @IsOptional() @IsIn(STATUS) status?: string;
}

export class InsuranceDto {
  @IsIn(['SEGURO_AUTO', 'SEGURO_APP', 'SEGURO_VIDA', 'PROTECAO_VEICULAR', 'ASSISTENCIA_24H', 'SEGURO_EMPRESARIAL']) categoria: string;
  @IsString() @MaxLength(160) seguradora: string;
  @IsString() @MaxLength(200) produto: string;
  @IsOptional() @IsString() @MaxLength(4000) cobertura?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) valor?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) comissaoPercentual?: number;
  @IsOptional() @IsDateString() validade?: string;
  @IsOptional() @IsIn(STATUS) status?: string;
}

export class CourseDto extends BaseItemDto {
  @IsString() @MaxLength(200) titulo: string;
  @IsOptional() @IsString() @MaxLength(160) instrutor?: string;
  @IsOptional() @IsInt() @Min(0) cargaHorariaHoras?: number;
  @IsOptional() @IsBoolean() certificado?: boolean;
  @IsOptional() @IsIn(['PRESENCIAL', 'ONLINE', 'HIBRIDO']) formato?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) valor?: number;
  @IsOptional() @IsString() @MaxLength(160) fornecedor?: string;
}

export class SubscriptionDto {
  @IsString() @MaxLength(200) nome: string;
  @IsOptional() @IsString() @MaxLength(4000) descricao?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) valor?: number;
  @IsOptional() @IsIn(['MENSAL', 'TRIMESTRAL', 'ANUAL']) periodicidade?: string;
  @IsOptional() @IsArray() beneficios?: string[];
  @IsOptional() @IsIn(STATUS) status?: string;
  // assinantesAtivos NÃO é aceito do cliente.
}

export class OfferDto {
  @IsString() @MaxLength(200) nome: string;
  @IsOptional() @IsString() @MaxLength(4000) descricao?: string;
  @IsIn(['PRODUTO', 'SERVICO']) tipoAlvo: string;
  @IsUUID() itemId: string;
  @IsIn(['PERCENTUAL', 'VALOR_FIXO']) tipoDesconto: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) desconto: number;
  @IsOptional() @IsDateString() validade?: string;
  @IsOptional() @IsInt() @Min(1) quantidade?: number;
  @IsOptional() @IsObject() disponibilidade?: Record<string, string>;
  @IsOptional() @IsIn(STATUS) status?: string;
  // quantidadeUsada NÃO é aceito do cliente.
}

export class OrderDto {
  @IsString() @MaxLength(160) clienteNome: string;
  @IsIn(['PRODUTO', 'SERVICO']) tipoItem: string;
  @IsUUID() itemId: string;
  @IsIn(['PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'SALDO_CARTEIRA', 'BOLETO']) formaPagamento: string;
  @IsOptional() @IsUUID() ofertaId?: string;
  @IsOptional() @IsUUID() parceiroId?: string;
  // valor / subtotal / desconto / comissaoPercentual / numero / status são DERIVADOS.
}

export class CommissionDto {
  @IsOptional() @IsUUID() pedidoId?: string;
  @IsOptional() @IsUUID() parceiroId?: string;
  @IsOptional() @IsString() @MaxLength(200) parceiroNome?: string;
  @IsOptional() @IsString() @MaxLength(200) itemNome?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) percentual?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) valorFixo?: number;
  // valorGerado / status / pagoEm são DERIVADOS.
}

export class ChangeStatusDto {
  @IsString() status: string;
}

// GATE 9 — PATCH aceita parcial (nenhum campo obrigatório na edição).
export class UpdateProductDto extends PartialType(ProductDto) {}
export class UpdateServiceDto extends PartialType(ServiceDto) {}
export class UpdateBenefitDto extends PartialType(BenefitDto) {}
export class UpdateAgreementDto extends PartialType(AgreementDto) {}
export class UpdateInsuranceDto extends PartialType(InsuranceDto) {}
export class UpdateCourseDto extends PartialType(CourseDto) {}
export class UpdateSubscriptionDto extends PartialType(SubscriptionDto) {}
export class UpdateOfferDto extends PartialType(OfferDto) {}
