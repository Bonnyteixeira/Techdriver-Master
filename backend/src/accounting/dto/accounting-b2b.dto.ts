import { IsIn, IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

// GATE 7.2 — DTOs do Portal Contábil B2B. Whitelist global (forbidNonWhitelisted)
// só protege contra mass-assignment se o @Body() for uma CLASSE com class-validator.
// Nenhum destes aceita role / tenantId / status / permissoes cruas de segurança.

export class CriarConviteDto {
  @IsString() @MinLength(14) @MaxLength(20) cnpj: string;
  @IsString() @MaxLength(160) emailConvidado: string;
  @IsOptional() @IsString() @MaxLength(200) razaoSocial?: string;
  @IsOptional() @IsObject() permissoes?: Record<string, Record<string, boolean>>;
  @IsOptional() @IsInt() @Min(1) @Max(90) validadeDias?: number;
}

export class AceitarConviteDto {
  @IsString() @MinLength(20) @MaxLength(80) token: string;
  @IsOptional() @IsString() @MaxLength(200) razaoSocial?: string;
  @IsOptional() @IsString() @MaxLength(200) nomeFantasia?: string;
  @IsOptional() @IsString() @MaxLength(160) nome?: string;
}

export class CriarSolicitacaoDto {
  @IsString() @MinLength(3) @MaxLength(240) assunto: string;
  @IsString() @MinLength(3) @MaxLength(8000) descricao: string;
  @IsOptional() @IsString() @MaxLength(7) periodo?: string;
  @IsOptional() @IsIn(['BAIXA', 'NORMAL', 'ALTA', 'URGENTE']) prioridade?: string;
}

export class ComentarSolicitacaoDto {
  @IsString() @MinLength(1) @MaxLength(4000) texto: string;
  @IsOptional() concluir?: boolean;
}

export class ResponderSolicitacaoDto {
  @IsString() @MinLength(1) @MaxLength(4000) texto: string;
  @IsOptional() @IsIn(['IN_PROGRESS', 'WAITING_FRANCHISE', 'ANSWERED', 'COMPLETED']) status?: string;
}

export class GerarPacoteDto {
  @IsInt() @Min(2000) @Max(2100) ano: number;
  @IsInt() @Min(1) @Max(12) mes: number;
  @IsOptional() @IsIn(['competencia', 'caixa']) regime?: string;
}

export class CriarExportacaoDto {
  @IsIn(['dre', 'indicadores', 'movimentacoes']) modulo: string;
  @IsOptional() @IsIn(['CSV', 'XLSX', 'PDF']) formato?: string;
  @IsOptional() @IsObject() filtros?: Record<string, unknown>;
}
