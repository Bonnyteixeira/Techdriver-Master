import { IsEnum, IsOptional, IsNumber, IsBoolean, IsString, Min, Max, IsInt } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { ModeloOperacao, ModoSaque, TimingRepasse } from '../entities/operational-rule.entity';

export class UpsertOperationalRuleDto {
  @ApiPropertyOptional() @IsOptional() @IsString() categoria?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() cidade?: string | null;

  @ApiPropertyOptional({ enum: ModeloOperacao }) @IsOptional() @IsEnum(ModeloOperacao) modeloOperacao?: ModeloOperacao;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) percentualMotorista?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) percentualFranquia?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) percentualMatriz?: number;

  @ApiPropertyOptional({ enum: ModoSaque }) @IsOptional() @IsEnum(ModoSaque) modoSaque?: ModoSaque;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) limiteDiario?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) limiteSemanal?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) limiteMensal?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) quantidadeMaximaSaques?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsString() horarioInicioSaque?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() horarioFimSaque?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) valorMinimoAprovacao?: number | null;

  @ApiPropertyOptional({ enum: TimingRepasse }) @IsOptional() @IsEnum(TimingRepasse) timingRepasse?: TimingRepasse;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() bloqueioSemDocumento?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() bloqueioAssinaturaVencida?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() bloqueioDiariaAtrasada?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() bloqueioContaSuspensa?: boolean;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() ativo?: boolean;
}
