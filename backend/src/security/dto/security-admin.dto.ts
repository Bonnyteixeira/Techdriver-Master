import { IsEnum, IsIn, IsISO8601, IsNumber, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OccurrenceType } from '../entities/security-occurrence.entity';
import { RiskLevel, IncidentStage } from '../entities/security-incident.entity';
import { FraudType, FraudTarget } from '../entities/security-fraud.entity';
import { BlockTarget, BlockReason } from '../entities/security-block.entity';
import { RiskTarget } from '../entities/security-risk-overlay.entity';
import { SecurityTipCategoria } from '../entities/security-tip.entity';
import { RiskAreaActions } from '../entities/security-risk-area.entity';

// GATE SECURITY 1.0 — o controller administrativo (security.controller.ts)
// usava `@Body() dto: any` em todo create/update: sem uma classe de DTO, o
// ValidationPipe global (whitelist/forbidNonWhitelisted) não tem o que
// validar e o corpo passa inteiro, sem checagem de tipo/campo, direto pro
// service. Estes DTOs fecham a porteira igual ao resto do projeto
// ("DTOs de classe matam mass-assign" — mesma correção aplicada em
// Corporativo/Marketplace). Campos gerenciados pelo servidor (id, tenantId,
// status, numero, criadoPor, ativo, timestamps) ficam de fora de propósito —
// quem decide esses é sempre o backend.

export class CreateOccurrenceAdminDto {
  @ApiProperty({ enum: OccurrenceType }) @IsEnum(OccurrenceType) tipo: OccurrenceType;
  @ApiProperty() @IsISO8601() data: string;
  @ApiProperty() @IsString() hora: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cidade?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() bairro?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() endereco?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() corridaId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() motoristaId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() passageiroId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() categoriaCorrida?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() lat?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() lng?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) resumo?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() providencias?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() observacoes?: string;
}

export class CreateIncidentAdminDto {
  @ApiProperty() @IsString() @MaxLength(200) titulo: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() ocorrenciaId?: string;
  @ApiProperty({ enum: RiskLevel }) @IsEnum(RiskLevel) classificacao: RiskLevel;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() responsavel?: string;
}

export class AdvanceIncidentDto {
  @ApiProperty({ enum: IncidentStage }) @IsEnum(IncidentStage) etapa: IncidentStage;
}

export class SetMonitorandoDto {
  @ApiProperty() @IsUUID() tenantId: string;
  @ApiProperty() monitorando: boolean;
}

export class CreateFraudAdminDto {
  @ApiProperty({ enum: FraudType }) @IsEnum(FraudType) tipo: FraudType;
  @ApiProperty({ enum: RiskLevel }) @IsEnum(RiskLevel) nivelRisco: RiskLevel;
  @ApiProperty({ enum: FraudTarget }) @IsEnum(FraudTarget) alvoTipo: FraudTarget;
  @ApiPropertyOptional() @IsOptional() @IsString() alvoId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() alvoNome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiProperty() @IsISO8601() detectadoEm: string;
}

export class CreateBlockAdminDto {
  @ApiProperty({ enum: BlockTarget }) @IsEnum(BlockTarget) alvoTipo: BlockTarget;
  @ApiProperty() @IsString() alvoId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() alvoNome?: string;
  @ApiProperty({ enum: BlockReason }) @IsEnum(BlockReason) motivo: BlockReason;
  @ApiPropertyOptional() @IsOptional() @IsString() observacoes?: string;
}

export class CreateRiskAreaAdminDto {
  @ApiProperty() @IsString() @MaxLength(120) nome: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cidade?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() estado?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() bairro?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiProperty({ enum: RiskLevel }) @IsEnum(RiskLevel) nivel: RiskLevel;
  @ApiProperty() @IsNumber() centroLat: number;
  @ApiProperty() @IsNumber() centroLng: number;
  @ApiProperty() @IsNumber() raioMetros: number;
  @ApiPropertyOptional() @IsOptional() acoes?: Partial<RiskAreaActions>;
}

export class UpdateRiskAreaAdminDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cidade?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() estado?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() bairro?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiPropertyOptional() @IsOptional() @IsEnum(RiskLevel) nivel?: RiskLevel;
  @ApiPropertyOptional() @IsOptional() @IsNumber() centroLat?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() centroLng?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() raioMetros?: number;
  @ApiPropertyOptional() @IsOptional() acoes?: Partial<RiskAreaActions>;
  @ApiPropertyOptional() @IsOptional() ativo?: boolean;
}

export class AdminTriggerPanicDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() motoristaId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() motoristaNome?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() passageiroId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() passageiroNome?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() corridaId?: string;
  @ApiProperty() @IsNumber() lat: number;
  @ApiProperty() @IsNumber() lng: number;
  @ApiPropertyOptional() @IsOptional() @IsString() observacoes?: string;
}

export class CreateTipAdminDto {
  @ApiProperty() @IsString() @MaxLength(150) titulo: string;
  @ApiProperty() @IsString() conteudo: string;
  @ApiPropertyOptional({ enum: SecurityTipCategoria }) @IsOptional() @IsEnum(SecurityTipCategoria) categoria?: SecurityTipCategoria;
  @ApiPropertyOptional() @IsOptional() @IsNumber() ordem?: number;
  @ApiPropertyOptional() @IsOptional() ativo?: boolean;
}

export class UpdateTipAdminDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) titulo?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() conteudo?: string;
  @ApiPropertyOptional({ enum: SecurityTipCategoria }) @IsOptional() @IsEnum(SecurityTipCategoria) categoria?: SecurityTipCategoria;
  @ApiPropertyOptional() @IsOptional() @IsNumber() ordem?: number;
  @ApiPropertyOptional() @IsOptional() ativo?: boolean;
}

export class UpdateSecurityRulesDto {
  @ApiPropertyOptional() @IsOptional() exigirSelfieMotorista?: boolean;
  @ApiPropertyOptional() @IsOptional() exigirSelfiePassageiro?: boolean;
  @ApiPropertyOptional() @IsOptional() pinEmbarque?: boolean;
  @ApiPropertyOptional() @IsOptional() pinDesembarque?: boolean;
  @ApiPropertyOptional() @IsOptional() codigoSeguranca?: boolean;
  @ApiPropertyOptional() @IsOptional() limiteCorridasNoturnas?: boolean;
  @ApiPropertyOptional() @IsOptional() monitoramentoAutomatico?: boolean;
  @ApiPropertyOptional() @IsOptional() alertaAreaRisco?: boolean;
  @ApiPropertyOptional() @IsOptional() bloqueioAutomaticoFraude?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() sosTelefoneCentral?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() sosWhatsappCentral?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsNumber() sosMaxContatosEmergencia?: number;
}

export class OccurrenceStatusDto {
  @ApiProperty() @IsIn(['ABERTA', 'EM_ANALISE', 'EM_TRATATIVA', 'RESOLVIDA', 'ARQUIVADA']) status: string;
}

export class FraudStatusDto {
  @ApiProperty() @IsIn(['ABERTA', 'EM_ANALISE', 'CONFIRMADA', 'DESCARTADA']) status: string;
}

export class WarnDto {
  @ApiProperty() @IsString() @MaxLength(80) modulo: string;
  @ApiProperty() @IsString() @MaxLength(200) registroAfetado: string;
}
