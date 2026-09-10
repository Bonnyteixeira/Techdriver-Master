import { Type } from 'class-transformer';
import {
  IsBoolean, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Max, Min, ValidateNested,
} from 'class-validator';

// Gate Enterprise Central de Despacho — Critério 8 (mass assignment). Os 6
// endpoints de escrita usavam `@Body() dto: any`, sem NENHUMA classe pro
// ValidationPipe global validar/whitelistar contra — qualquer campo extra no
// corpo (inclusive `id`/`tenantId`) chegava intacto ao service. Em
// upsertCategoryRule/createModel isso alcançava `.save()`/`.create()` do
// TypeORM SEM whitelist nenhuma no meio do caminho: um `id` de outro
// tenant no corpo sequestrava o save() pra UPDATE de uma linha alheia (IDOR
// real, não teórico — TypeORM faz upsert por PK quando o objeto já tem
// `id`). Nenhuma destas classes aceita `id`/`tenantId` — ambos são sempre
// resolvidos no controller/service a partir do JWT/query, nunca do corpo.
export const METODOS_VALIDOS = ['OFERTA_ABERTA', 'PROXIMIDADE', 'FILA_ROTATIVA', 'FAVORITO', 'ESPECIFICO', 'INTELIGENTE'] as const;
export const CRITERIOS_FILA_ROTATIVA_VALIDOS = ['MAIS_TEMPO_SEM_CORRIDA', 'MENOS_CORRIDAS_DIA', 'ORDEM_ENTRADA', 'ALEATORIO'] as const;

// Gate Final Enterprise (2ª passagem) — o campo `categoriasAplicaveis` por
// método foi REMOVIDO: nunca era lido por `DispatchService.resolve()` nem por
// `resolveEffectiveDispatchConfig()` (roteamento por categoria de verdade é a
// tela "Regras por Categoria" → `DispatchCategoryRule`, essa sim aplicada na
// cascata). Era uma superfície de configuração decorativa com validação de
// formulário que não produzia efeito nenhum no motor. Linhas antigas em
// `dispatch_settings.metodos` que ainda carregam a chave são higienizadas na
// leitura por `mesclarMetodos()` (nunca devolvidas ao cliente).
class OfertaAbertaDto {
  @IsBoolean() ativo: boolean;
  @IsInt() @Min(1) @Max(200) maxMotoristas: number;
  @IsInt() @Min(1) @Max(600) tempoAceiteSeg: number;
  @IsBoolean() expandirAutomaticamente: boolean;
  @IsInt() @Min(1) @Max(600) intervaloExpansaoSeg: number;
  @IsNumber() @Min(0.1) @Max(200) raioMaximoKm: number;
}

class ProximidadeDto {
  @IsNumber() @Min(0) @Max(200) raioInicialKm: number;
  @IsInt() @Min(1) @Max(600) tempoAceiteSeg: number;
  @IsBoolean() expandirAutomaticamente: boolean;
  @IsNumber() @Min(0.1) @Max(50) incrementoRaioKm: number;
  @IsNumber() @Min(0.1) @Max(200) raioMaximoKm: number;
}

class FilaRotativaDto {
  @IsIn(CRITERIOS_FILA_ROTATIVA_VALIDOS) criterio: string;
}

class FavoritoDto {
  @IsBoolean() ativo: boolean;
  @IsInt() @Min(1) @Max(600) tempoPrioridadeSeg: number;
  @IsIn(['OFERTA_ABERTA', 'PROXIMIDADE', 'FILA_ROTATIVA']) aposTempoEsgotado: string;
}

class EspecificoDto {
  @IsBoolean() permiteFranquia: boolean;
  @IsBoolean() permiteMatriz: boolean;
}

export class UpdateMetodosDto {
  @IsOptional() @IsIn(METODOS_VALIDOS) metodoAtivo?: string;
  @IsOptional() @ValidateNested() @Type(() => OfertaAbertaDto) ofertaAberta?: OfertaAbertaDto;
  @IsOptional() @ValidateNested() @Type(() => ProximidadeDto) proximidade?: ProximidadeDto;
  @IsOptional() @ValidateNested() @Type(() => FilaRotativaDto) filaRotativa?: FilaRotativaDto;
  @IsOptional() @ValidateNested() @Type(() => FavoritoDto) favorito?: FavoritoDto;
  @IsOptional() @ValidateNested() @Type(() => EspecificoDto) especifico?: EspecificoDto;
}

export class UpdateRaioDto {
  @IsOptional() @IsNumber() @Min(0) @Max(200) raioInicialKm?: number;
  @IsOptional() @IsNumber() @Min(0.1) @Max(200) raioMaximoKm?: number;
  @IsOptional() @IsNumber() @Min(0.1) @Max(50) incrementoKm?: number;
  @IsOptional() @IsInt() @Min(1) @Max(600) tempoEntreExpansoesSeg?: number;
  // `expandirAteEncontrar` é lido em resolveEffectiveDispatchConfig() (compõe
  // com gerais.expansaoAutomatica). Gate Final Enterprise (2ª passagem):
  // `pararAoAtingirMaximo`/`ignorarIndisponiveis` foram REMOVIDOS — descreviam
  // comportamento não-negociável do motor (nunca passa do raio máximo;
  // offline/ocupado/bloqueado nunca entra na busca), nunca eram lidos, e
  // desligá-los não teria semântica coerente.
  @IsOptional() @IsBoolean() expandirAteEncontrar?: boolean;
}

export class UpdateExcecoesDto {
  @IsOptional() @IsBoolean() exigeOnline?: boolean;
  // exigeAprovado/semBloqueiosAdministrativos/semSuspensaoOperacional são
  // aceitos no corpo (retrocompat com a tela, que sempre os envia) mas o
  // service SEMPRE os força pra `true` antes de persistir — não são
  // portões desativáveis (ver DispatchService.updateExcecoes). Status ATIVO
  // já é a fonte única de "pode operar" da plataforma inteira (ver
  // Motorista.MotoristaSatus); expor um jeito de desligar essa checagem só
  // no despacho seria um jeito indireto de furar bloqueio/suspensão.
  @IsOptional() @IsBoolean() exigeAprovado?: boolean;
  @IsOptional() @IsBoolean() exigeVeiculoAprovado?: boolean;
  @IsOptional() @IsBoolean() exigeDocumentacaoValida?: boolean;
  @IsOptional() @IsBoolean() exigeCnhValida?: boolean;
  @IsOptional() @IsBoolean() semBloqueiosAdministrativos?: boolean;
  @IsOptional() @IsBoolean() semSuspensaoOperacional?: boolean;
  @IsOptional() @IsBoolean() permiteMultiplasCorridasSimultaneas?: boolean;
  // permiteCorridaDurantePausa: aceito e persistido por retrocompat com a
  // tela, mas sem efeito hoje — não existe nenhum estado de "pausa
  // programada" no cadastro do motorista em produto nenhum da plataforma
  // (INATIVO já cobre a pausa por escolha do motorista, ver seed de ajuda).
  // Mesma classe de Distribuição Inteligente: não fabricamos um
  // comportamento pra um conceito que não existe em nenhuma tela.
  @IsOptional() @IsBoolean() permiteCorridaDurantePausa?: boolean;
  @IsOptional() @IsBoolean() permiteCorridaSemFotoAprovada?: boolean;
}

export class UpdateGeraisDto {
  @IsOptional() @IsInt() @Min(1) @Max(600) tempoPadraoAceiteSeg?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(200) raioInicialPadraoKm?: number;
  @IsOptional() @IsNumber() @Min(0.1) @Max(200) raioMaximoPadraoKm?: number;
  @IsOptional() @IsBoolean() expansaoAutomatica?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(600) tempoEntreExpansoesSeg?: number;
  @IsOptional() @IsBoolean() cancelarAutomaticamenteExpiradas?: boolean;
  @IsOptional() @IsBoolean() reencaminharRecusadas?: boolean;
  @IsOptional() @IsBoolean() expandirBuscaAutomaticamente?: boolean;
  @IsOptional() @IsBoolean() registrarHistoricoDistribuicao?: boolean;
}

export class UpsertCategoryRuleDto {
  @IsUUID() categoriaId: string;
  @IsIn(METODOS_VALIDOS) metodo: string;
  @IsInt() @Min(1) @Max(600) tempoAceiteSeg: number;
  @IsNumber() @Min(0) @Max(200) raioInicialKm: number;
  @IsNumber() @Min(0.1) @Max(200) raioMaximoKm: number;
  @IsBoolean() expansaoAutomatica: boolean;
  @IsBoolean() ativo: boolean;
}

export class CreateModelDto {
  @IsString() nome: string;
  @IsOptional() @IsString() descricao?: string;
  @IsIn(METODOS_VALIDOS) metodoPrincipal: string;
  @IsObject() configuracoes: Record<string, any>;
}

// Critério 5 do Gate Enterprise ("criar/EDITAR/aplicar/remover modelo") —
// antes só existiam create/delete/aplicar; editar um modelo salvo não tinha
// endpoint nenhum (nem no controller, nem na tela).
export class UpdateModelDto {
  @IsOptional() @IsString() nome?: string;
  @IsOptional() @IsString() descricao?: string;
  @IsOptional() @IsIn(METODOS_VALIDOS) metodoPrincipal?: string;
  @IsOptional() @IsObject() configuracoes?: Record<string, any>;
}
