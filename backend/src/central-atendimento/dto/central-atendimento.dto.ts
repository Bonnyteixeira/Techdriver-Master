import {
  IsString, IsOptional, IsEnum, IsNumber, IsUUID, IsBoolean, IsArray, MaxLength, Min, Matches, ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PagamentoMetodo } from '../../corridas/entities/corrida.entity';
import { CanalAtendimento } from '../entities/atendimento.entity';

export enum TipoSolicitacao {
  IMEDIATA = 'IMEDIATA',
  AGENDADA = 'AGENDADA',
}

// ── Nova Solicitação (endpoint orquestrador) ──────────────────────────────
// O servidor: resolve/cria o passageiro avulso, cria a corrida (via
// CorridasService — DispatchService assume o despacho) OU o agendamento,
// registra o Atendimento com o operador do JWT, audita e emite métrica.
export class CriarAtendimentoDto {
  @ApiProperty({ enum: CanalAtendimento })
  @IsEnum(CanalAtendimento)
  canal: CanalAtendimento;

  @ApiProperty()
  @IsString()
  @MaxLength(160)
  clienteNome: string;

  @ApiProperty({ description: 'Telefone do cliente — dígitos ou formatado; normalizado no servidor' })
  @IsString()
  @Matches(/\d{10,13}/, { message: 'clienteTelefone deve conter de 10 a 13 dígitos' })
  clienteTelefone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  whatsapp?: string;

  @ApiPropertyOptional({ description: 'ClienteFrequente.id, quando o atendimento parte de um cliente já cadastrado' })
  @IsOptional()
  @IsUUID()
  clienteFrequenteId?: string;

  @ApiProperty()
  @IsUUID()
  categoriaId: string;

  @ApiProperty()
  @IsString()
  @MaxLength(300)
  origemEndereco: string;

  @ApiProperty()
  @IsNumber()
  origemLat: number;

  @ApiProperty()
  @IsNumber()
  origemLng: number;

  @ApiProperty()
  @IsString()
  @MaxLength(300)
  destinoEndereco: string;

  @ApiProperty()
  @IsNumber()
  destinoLat: number;

  @ApiProperty()
  @IsNumber()
  destinoLng: number;

  @ApiPropertyOptional({ enum: PagamentoMetodo })
  @IsOptional()
  @IsEnum(PagamentoMetodo)
  pagamentoMetodo?: PagamentoMetodo;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  serviceOptionIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  observacoes?: string;

  @ApiProperty({ enum: TipoSolicitacao, default: TipoSolicitacao.IMEDIATA })
  @IsEnum(TipoSolicitacao)
  tipo: TipoSolicitacao;

  @ApiPropertyOptional({ description: 'Obrigatório quando tipo=AGENDADA — ISO date (YYYY-MM-DD)' })
  @ValidateIf((o: CriarAtendimentoDto) => o.tipo === TipoSolicitacao.AGENDADA)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'dataAgendamento deve ser YYYY-MM-DD' })
  dataAgendamento?: string;

  @ApiPropertyOptional({ description: 'Obrigatório quando tipo=AGENDADA — HH:mm' })
  @ValidateIf((o: CriarAtendimentoDto) => o.tipo === TipoSolicitacao.AGENDADA)
  @Matches(/^\d{2}:\d{2}$/, { message: 'horaAgendamento deve ser HH:mm' })
  horaAgendamento?: string;

  // Papel Matriz opera em nome de uma franquia — papel de franquia tem este
  // campo ignorado (travado no tenant do JWT), mesma regra de todo o projeto.
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tenantId?: string;
}

export class CancelarAtendimentoDto {
  @ApiProperty()
  @IsString()
  @MaxLength(300)
  motivo: string;
}

// ── Clientes Frequentes ──────────────────────────────────────────────────
export class CriarClienteFrequenteDto {
  @ApiProperty()
  @IsString()
  @MaxLength(160)
  nome: string;

  @ApiProperty()
  @IsString()
  @Matches(/\d{10,13}/, { message: 'telefone deve conter de 10 a 13 dígitos' })
  telefone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  whatsapp?: string;

  @ApiProperty()
  @IsString()
  @MaxLength(300)
  enderecoPrincipal: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  enderecoSecundario?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  observacoes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tenantId?: string;
}

export class AtualizarClienteFrequenteDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  nome?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/\d{10,13}/, { message: 'telefone deve conter de 10 a 13 dígitos' })
  telefone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  whatsapp?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  enderecoPrincipal?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  enderecoSecundario?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  observacoes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  ativo?: boolean;
}

// ── Configuração ─────────────────────────────────────────────────────────
export class AtualizarConfiguracaoDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() permitirTelefone?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() permitirWhatsapp?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() permitirAgendamento?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() cadastroAutomaticoCliente?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() historicoEnderecos?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() enderecosFavoritos?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tenantId?: string;
}

// ── Exportação CSV (server-side, auditada) ───────────────────────────────
export enum RecursoExportavel {
  ATENDIMENTOS = 'atendimentos',
  CLIENTES_FREQUENTES = 'clientes-frequentes',
}

export class ExportarCsvDto {
  @ApiProperty({ enum: RecursoExportavel })
  @IsEnum(RecursoExportavel)
  recurso: RecursoExportavel;

  @ApiPropertyOptional({ description: 'Filtro de data inicial (ISO) — só para atendimentos' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}/, { message: 'dataInicial deve ser ISO 8601' })
  dataInicial?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}/, { message: 'dataFinal deve ser ISO 8601' })
  dataFinal?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tenantId?: string;
}

// ── Filtros de listagem ──────────────────────────────────────────────────
export class ListarAtendimentosQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() tenantId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() operadorUserId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() clienteNome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() clienteTelefone?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}/) dataInicial?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}/) dataFinal?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1) limit?: number;
}
