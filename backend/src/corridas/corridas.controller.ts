import {
  Controller, Get, Post, Patch, Body, Param, Query,
  UseGuards, UseInterceptors, ParseUUIDPipe, ParseIntPipe, ParseEnumPipe, BadRequestException, Headers,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsEnum, IsOptional, IsString, IsNumber, IsUUID, IsBoolean, Min, Max, MaxLength, IsArray, ArrayMaxSize } from 'class-validator';
import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { CorridasService, RequestingUser, readScopeOrDeny, MinhasFiltros } from './corridas.service';
import { CreateCorridaDto } from './dto/create-corrida.dto';
import { UpdateCorridaDto } from './dto/update-corrida.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AllowAnyAuthenticated } from '../common/decorators/allow-any-authenticated.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import { CorridaStatus, CancelamentoMotivo, PagamentoMetodo } from './entities/corrida.entity';
import { CorridaMensagemTexto } from './entities/corrida-mensagem.entity';
import { PaymentsService } from '../payments/payments.service';
import { assertValidTenantIdParam } from '../common/utils/tenant-scope.util';
import { HeatmapService } from '../heatmap/heatmap.service';
import { OcultarSegredosEmbarqueInterceptor } from './ocultar-segredos-embarque.interceptor';
import { RatingsService } from '../ratings/ratings.service';
import { RatingTarget } from '../ratings/entities/rating.entity';
import { RATING_TAGS_MAX } from '../ratings/rating-tags';
import { ReciboCorridaService } from './recibo-corrida.service';

// F3-13 — nova tentativa de pagamento na MESMA corrida (outro cartão ou Pix).
class NovaTentativaPagamentoDto {
  @ApiProperty({ enum: [PagamentoMetodo.CARTAO_CREDITO, PagamentoMetodo.CARTAO_DEBITO, PagamentoMetodo.PIX] })
  @IsEnum(PagamentoMetodo)
  metodo: PagamentoMetodo;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  cartaoId?: string;
}

class AceitarCorridaDto {
  @ApiProperty() @IsUUID() motoristaId: string;
  @ApiProperty() @IsUUID() veiculoId: string;
  // Card 02 — posição real do motorista no momento do aceite (best-effort;
  // ausente quando o app ainda não tem permissão de localização concedida —
  // nunca bloqueia o aceite por isso).
  @ApiPropertyOptional() @IsOptional() @IsNumber() latitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() longitude?: number;
  // Missão Enterprise Gold (achado C2 — Regras Operacionais,
  // `exigirConfirmacaoMotorista`) — obrigatório e precisa ser `true` quando
  // algum serviço anexado exige; ver CorridasService.aceitar().
  @ApiPropertyOptional({ description: 'Obrigatório (true) quando algum serviço anexado exige confirmação do motorista' })
  @IsOptional() confirmarServicos?: boolean;
}

class AprovarOperacionalDto {
  @ApiProperty() @IsBoolean() aprovar: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) motivo?: string;
}

class MensagemRapidaDto {
  @ApiProperty({ enum: CorridaMensagemTexto }) @IsEnum(CorridaMensagemTexto) texto: CorridaMensagemTexto;
}

// GATE FINAL (Zero Ressalvas) — Segurança & Risco, ressalva 01. Só exigido de
// fato quando a corrida nasceu dentro de uma Área de Risco com
// exigirPin/exigirCodigoEmbarque (CorridasService.iniciar valida); corridas
// fora de área de risco continuam iniciando sem nada aqui, corpo opcional.
class IniciarCorridaDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(6) pin?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(8) codigoEmbarque?: string;
}

class FinalizarCorridaDto {
  // P0-10 / T-05: distância e duração são MEDIDAS no servidor (trilha de GPS
  // da viagem / rota real; relógio do servidor). Os campos continuam aceitos
  // só por compatibilidade com apps antigos e vão para o rastro como
  // conferência — nunca entram no preço nem no repasse.
  @ApiPropertyOptional({ deprecated: true }) @IsOptional() @IsNumber() @Min(0) @Max(100_000) distanciaKm?: number;
  @ApiPropertyOptional({ deprecated: true }) @IsOptional() @IsNumber() @Min(0) @Max(100_000) duracaoMinutos?: number;
  // C-09 (hardening): `valorTotal` NÃO entra mais no DTO. O servidor sempre
  // recalcula o valor final pelo PricingEngine (tarifa do tenant/categoria +
  // acréscimo dinâmico + serviços + pedágio/taxa capados) — o valor do app
  // nunca foi fonte de verdade, só ia pro rastro como `valorInformado`.
  // F6-02: pedágio declarado pelo motorista — validado no servidor contra o
  // teto da franquia. A taxa de espera é calculada no servidor (o valor do
  // app é ignorado, mantido só por compatibilidade).
  @ApiPropertyOptional() @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(10_000) pedagios?: number;
  @ApiPropertyOptional({ deprecated: true }) @IsOptional() @IsNumber() @Min(0) taxaEspera?: number;
}

// RN-064 / TELA-31 — confirmação do pagamento em dinheiro pelo motorista.
class ConfirmarDinheiroDto {
  @ApiProperty() @IsBoolean() recebido: boolean;
  // Valor entregue pelo passageiro (troco calculado no servidor). Ausente = o valor exato.
  @ApiPropertyOptional() @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100_000) valorRecebido?: number;
}

class CancelarCorridaDto {
  @ApiProperty({ enum: CancelamentoMotivo }) @IsEnum(CancelamentoMotivo) motivo: CancelamentoMotivo;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
}

class AtualizarStatusDto {
  @ApiProperty({ enum: CorridaStatus }) @IsEnum(CorridaStatus) status: CorridaStatus;
  @ApiPropertyOptional() @IsOptional() @IsNumber() latitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() longitude?: number;
}

class AvaliarPassageiroDto {
  @ApiProperty({ minimum: 1, maximum: 5 }) @IsNumber() score: number;
  @ApiPropertyOptional() @IsOptional() @IsString() comentario?: string;
  // F7-03: validadas contra RATING_TAGS.PASSENGER no RatingsService.
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(RATING_TAGS_MAX) @IsString({ each: true }) @MaxLength(40, { each: true }) tags?: string[];
}


// Gate Mapa de Calor (auditoria ofensiva) — ver comentário em getHeatmap().
// Isolado nesta função (em vez de ir para tenant-scope.util.ts) para não
// alterar nenhum outro controller/rota fora do escopo desta auditoria.
function assertValidHeatmapFilters(dataInicial?: string, dataFinal?: string, status?: string): void {
  if (dataInicial && Number.isNaN(Date.parse(dataInicial))) {
    throw new BadRequestException('dataInicial inválida — informe uma data no formato ISO 8601.');
  }
  if (dataFinal && Number.isNaN(Date.parse(dataFinal))) {
    throw new BadRequestException('dataFinal inválida — informe uma data no formato ISO 8601.');
  }
  if (status && !(Object.values(CorridaStatus) as string[]).includes(status)) {
    throw new BadRequestException('status inválido — valor fora do enum CorridaStatus.');
  }
}

/**
 * Período da listagem (GET /corridas?dataInicial&dataFinal) — data inválida ou
 * intervalo invertido é 400 (nunca chega como `Invalid Date` ao SQL). Intervalo
 * limitado a 400 dias para a consulta não varrer a base inteira por engano.
 */
export function periodoDaConsulta(dataInicial?: string, dataFinal?: string): { desde?: Date; ate?: Date } | undefined {
  if (!dataInicial && !dataFinal) return undefined;
  const desde = dataInicial ? new Date(dataInicial) : undefined;
  const ate = dataFinal ? new Date(dataFinal) : undefined;
  if (desde && Number.isNaN(desde.getTime())) throw new BadRequestException('dataInicial inválida — informe uma data no formato ISO 8601.');
  if (ate && Number.isNaN(ate.getTime())) throw new BadRequestException('dataFinal inválida — informe uma data no formato ISO 8601.');
  if (desde && ate && desde > ate) throw new BadRequestException('Período inválido: a data inicial é posterior à final.');
  if (desde && ate && ate.getTime() - desde.getTime() > 400 * 86_400_000) throw new BadRequestException('Período muito longo: escolha no máximo 400 dias.');
  return { desde, ate };
}

@ApiTags('Corridas')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
// P0-20 / RN-060 — nenhuma resposta destas rotas leva PIN/código de embarque a um DRIVER.
@UseInterceptors(OcultarSegredosEmbarqueInterceptor)
@RequireModule('corridas')
@Controller('corridas')
export class CorridasController {
  constructor(
    private readonly corrService: CorridasService,
    private readonly paymentsService: PaymentsService,
    private readonly heatmapService: HeatmapService,
    private readonly ratingsService: RatingsService,
    private readonly reciboService: ReciboCorridaService,
  ) {}

  @Get()
  @AllowAnyAuthenticated() // listagem geral: DRIVER/PASSENGER caem em trilha própria no service (scopedTenantId fail-closed)
  @ApiOperation({ summary: 'Listar corridas' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'passageiroId', required: false })
  @ApiQuery({ name: 'motoristaId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: CorridaStatus })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @CurrentUser() user: RequestingUser & { sub: string },
    @Query('tenantId') tenantId?: string,
    @Query('passageiroId') passageiroId?: string,
    @Query('motoristaId') motoristaId?: string,
    // Gate adversarial Central Operacional Live (F-03): status inválido
    // chegava até a query TypeORM contra a coluna enum e virava 500
    // (QueryFailedError não capturado), nunca SQL injection (bind
    // parametrizado). ParseEnumPipe valida antes do service — 400 limpo.
    @Query('status', new ParseEnumPipe(CorridaStatus, { optional: true })) status?: CorridaStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    // Período (data da solicitação, `created_at`): instantes ISO calculados no
    // fuso de quem consulta (Hoje/Semana/Mês/Personalizado do painel).
    @Query('dataInicial') dataInicial?: string,
    @Query('dataFinal') dataFinal?: string,
    // Listagem do painel (Corridas): busca/endereço/categoria no servidor.
    @Query('busca') busca?: string,
    @Query('endereco') endereco?: string,
    @Query('categoriaId', new ParseUUIDPipe({ optional: true })) categoriaId?: string,
  ) {
    const periodo = periodoDaConsulta(dataInicial, dataFinal);
    if ((busca?.length ?? 0) > 100 || (endereco?.length ?? 0) > 100) {
      throw new BadRequestException('Texto de busca muito longo (máx. 100 caracteres)');
    }
    // DRIVER nunca controla motoristaId por query string aqui — GET / não tem
    // @Roles (é a listagem administrativa geral) mas se um motorista logado
    // chamar, só pode ver as próprias corridas. Ver GET /corridas/minhas pra
    // trilha dedicada do app (mesmo resultado, sem depender do cliente se
    // comportar bem). tenantId é irrelevante nessa trilha (findMinhas nunca o
    // usa), então a validação de formato abaixo só roda na trilha que de fato
    // repassa tenantId adiante.
    if (user.role === Role.DRIVER) {
      const result = await this.corrService.findMinhas(user.sub, { status, dataInicial, dataFinal }, +page, +limit);
      return { success: true, ...result };
    }
    // GATE IA & INSIGHTS (segurança) — achado real: um tenantId malformado
    // (não-UUID) mandado por um papel Matriz chegava intacto até a query SQL
    // contra a coluna uuid e virava 500 (nunca vazava dado, o filtro global já
    // sanitiza a resposta, mas era um 400 de validação mal-classificado). Só
    // vale a pena validar pro papel que de fato usa o parâmetro livremente
    // (ADMIN_ROLES, mesmo conjunto de scopedTenantId/readScopeOrDeny) — papel
    // de franquia tem o parâmetro ignorado de qualquer forma. Validado ANTES
    // de chamar o service (não mexe na lógica de agregação de
    // findAll/getStats/getHeatmapData).
    if (ADMIN_ROLES.includes(user.role)) assertValidTenantIdParam(tenantId);
    const result = await this.corrService.findAll(user, tenantId, passageiroId, motoristaId, status, +page, +limit, periodo, { busca, endereco, categoriaId });
    return { success: true, ...result };
  }

  @Get('stats')
  // 3ª passada (red-team): `stats` expõe receitaTotal (SUM valor_total do
  // tenant) — dado comercial. Sem @Roles, um PASSENGER/DRIVER lia a receita da
  // franquia. Restrito a papéis administrativos (mesmo conjunto de PATCH /:id).
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Estatísticas de corridas' })
  async getStats(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    if (ADMIN_ROLES.includes(user.role)) assertValidTenantIdParam(tenantId);
    const data = await this.corrService.getStats(readScopeOrDeny(user, tenantId));
    return { success: true, data };
  }

  // Rota de UM segmento — precisa vir ANTES de GET ':id', mesmo motivo já
  // documentado em 'heatmap'/'oferta-pendente' logo abaixo/acima nesta classe.
  @Get('motoristas-ranking')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Top 5 motoristas por taxa de cancelamento (mín. 3 corridas) — agregado em SQL, sem cap de linhas' })
  async getMotoristasRanking(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    if (ADMIN_ROLES.includes(user.role)) assertValidTenantIdParam(tenantId);
    const data = await this.corrService.getMotoristasRanking(readScopeOrDeny(user, tenantId));
    return { success: true, data };
  }

  // Rota de UM segmento — precisa vir ANTES de GET ':id'.
  @Get('tendencia')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Série semanal de volume + cancelamento pros últimos 30/90/180 dias, com variação vs. janela anterior equivalente' })
  @ApiQuery({ name: 'dias', required: false, enum: [30, 90, 180] })
  async getTendenciaOperacional(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('dias') dias?: string,
  ) {
    assertValidTenantIdParam(tenantId);
    const diasNum = Number(dias);
    const janela: 30 | 90 | 180 = diasNum === 90 ? 90 : diasNum === 180 ? 180 : 30;
    const data = await this.corrService.getTendenciaOperacional(readScopeOrDeny(user, tenantId), janela);
    return { success: true, data };
  }

  // @RequireModule aqui sobrepõe o 'corridas' da classe — Mapa de Calor é um módulo do
  // wizard à parte (id 'mapa-calor'), habilitável/desabilitável independente de Corridas.
  //
  // P7 (hardening — achado real ao ligar o mapa de calor no app do
  // motorista): faltava @CurrentUser()/scopedTenantId aqui — qualquer
  // usuário autenticado podia passar QUALQUER tenantId na query (ou omitir
  // e ver a agregação de TODAS as franquias juntas), sem checar se o
  // requester tinha acesso àquele tenant. Mesmo princípio de isolamento
  // multi-tenant já aplicado em findAll() logo acima nesta classe.
  @Get('heatmap')
  @AllowAnyAuthenticated() // readScopeOrDeny fail-closed + só agregação, nunca posição de terceiro
  @RequireModule('mapa-calor', 'central-inteligencia-urbana')
  @ApiOperation({ summary: 'Agregação real de corridas por franquia + amostra de pontos — Mapa de Calor' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'dataInicial', required: false })
  @ApiQuery({ name: 'dataFinal', required: false })
  @ApiQuery({ name: 'status', required: false, enum: CorridaStatus })
  async getHeatmap(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('dataInicial') dataInicial?: string,
    @Query('dataFinal') dataFinal?: string,
    @Query('status') status?: CorridaStatus,
  ) {
    if (ADMIN_ROLES.includes(user.role)) assertValidTenantIdParam(tenantId);
    // Gate Mapa de Calor (auditoria ofensiva): dataInicial/dataFinal/status
    // malformados (ex.: `2026-01-01' OR '1'='1`, `NAO_EXISTE_XYZ`) chegavam
    // intactos até a query SQL parametrizada — nunca uma injeção real (o
    // TypeORM QueryBuilder já parametriza tudo), mas o driver pg rejeitava o
    // cast (data/enum inválidos) e isso subia como 500 genérico — um 400 de
    // validação mal-classificado, mesmo defeito que assertValidTenantIdParam
    // já corrigiu para tenantId. Ao contrário de tenantId (ignorado para
    // papel de franquia/DRIVER/PASSENGER), estes 3 parâmetros são repassados
    // ao service para QUALQUER papel — por isso a validação roda sempre,
    // não só para ADMIN_ROLES.
    assertValidHeatmapFilters(dataInicial, dataFinal, status);
    // Gate Mapa de Calor Enterprise — a agregação ao vivo sobre a tabela
    // `corridas` inteira (P95 > 4s a 1M corridas) foi substituída pela
    // arquitetura de snapshots agregados (HeatmapService lê heatmap_snapshots
    // + só o dia corrente ao vivo). Rota mantida por compatibilidade; o Painel
    // Master agora consome GET /heatmap diretamente.
    const data = await this.heatmapService.getHeatmap({
      user: user as { role: Role; tenantId?: string; sub?: string },
      tenantIdParam: tenantId,
      dataInicial,
      dataFinal,
      status,
    });
    return { success: true, data };
  }

  // Rota de UM segmento, mesmo motivo já documentado em 'oferta-pendente'
  // logo abaixo: precisa vir ANTES de GET ':id'. Sem @RequireModule próprio
  // (herda 'corridas' da classe) e sem @Roles (aberto a qualquer autenticado,
  // mesmo padrão do heatmap acima — nunca expõe posição de terceiros, só o
  // nível agregado).
  @Get('status-operacional')
  @AllowAnyAuthenticated() // nível agregado (verde/amarelo/vermelho), nunca posições
  @ApiOperation({ summary: 'Nível agregado de movimento (verde/amarelo/vermelho) — nunca expõe posições de motoristas' })
  @ApiQuery({ name: 'tenantId', required: false })
  async getStatusOperacional(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    if (ADMIN_ROLES.includes(user.role)) assertValidTenantIdParam(tenantId);
    const data = await this.corrService.getStatusOperacional(user, tenantId);
    return { success: true, data };
  }

  // Split 2 — Card de Oferta de Corrida. Rota de UM segmento (igual 'stats'/
  // 'heatmap' acima) — precisa vir ANTES de GET ':id' no registro, senão o
  // Express casa "oferta-pendente" como se fosse um :id (mesmo achado real
  // documentado em MotoristasModule).
  @Get('oferta-pendente')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Oferta de corrida pendente pro motorista logado (Card de Oferta) — null quando não há nenhuma' })
  async getOfertaPendente(@CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.corrService.getOfertaPendente(user.sub);
    return { success: true, data };
  }

  // Card 02 — Corrida Aceita. Rota de UM segmento, mesmo motivo já
  // documentado acima em 'oferta-pendente': precisa vir ANTES de GET ':id'.
  @Get('aceita-atual')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Corrida em andamento já aceita pelo motorista logado (Card 02) — null quando não há nenhuma' })
  async getCorridaAceita(@CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.corrService.getCorridaAceita(user.sub);
    return { success: true, data };
  }

  // Menu do Motorista — Histórico. Rota de UM segmento, mesmo motivo já
  // documentado acima em 'oferta-pendente'/'aceita-atual': precisa vir ANTES
  // de GET ':id'. Equivalente a GET / pra um DRIVER (ver findAll acima), só
  // existe como rota dedicada pra deixar explícito no client mobile.
  // Histórico do Motorista E do Passageiro — mesma rota, mesmos filtros; o
  // corpo de retorno muda (motoristaNome+avaliadoPeloPassageiro pro
  // passageiro vs. passageiroNome pro motorista), resolvido por user.role,
  // igual ao mesmo padrão já usado em findAll() acima.
  @Get('minhas')
  @Roles(Role.DRIVER, Role.PASSENGER)
  @ApiOperation({ summary: 'Histórico de corridas do usuário logado (motorista ou passageiro) — busca inteligente + filtros avançados' })
  @ApiQuery({ name: 'status', required: false, enum: CorridaStatus })
  @ApiQuery({ name: 'categoriaId', required: false })
  @ApiQuery({ name: 'periodo', required: false, enum: ['hoje', 'semana', 'mes'] })
  @ApiQuery({ name: 'dataInicial', required: false })
  @ApiQuery({ name: 'dataFinal', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findMinhas(
    @CurrentUser() user: RequestingUser & { sub: string },
    @Query('status') status?: CorridaStatus,
    @Query('categoriaId') categoriaId?: string,
    @Query('periodo') periodo?: 'hoje' | 'semana' | 'mes',
    @Query('dataInicial') dataInicial?: string,
    @Query('dataFinal') dataFinal?: string,
    @Query('search') search?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const filtros: MinhasFiltros = { status, categoriaId, periodo, dataInicial, dataFinal, search };
    const result = user.role === Role.PASSENGER
      ? await this.corrService.findMinhasComoPassageiro(user.sub, filtros, +page, +limit)
      : await this.corrService.findMinhas(user.sub, filtros, +page, +limit);
    return { success: true, ...result };
  }

  @Get('minhas/resumo-periodo')
  @Roles(Role.DRIVER, Role.PASSENGER)
  @ApiOperation({ summary: 'Resumo do Histórico para os mesmos filtros da listagem (Corridas/Ganhos/Km/Tempo Online pro motorista; Corridas/Valor Gasto/Km pro passageiro)' })
  @ApiQuery({ name: 'status', required: false, enum: CorridaStatus })
  @ApiQuery({ name: 'categoriaId', required: false })
  @ApiQuery({ name: 'periodo', required: false, enum: ['hoje', 'semana', 'mes'] })
  @ApiQuery({ name: 'dataInicial', required: false })
  @ApiQuery({ name: 'dataFinal', required: false })
  @ApiQuery({ name: 'search', required: false })
  async getResumoPeriodo(
    @CurrentUser() user: RequestingUser & { sub: string },
    @Query('status') status?: CorridaStatus,
    @Query('categoriaId') categoriaId?: string,
    @Query('periodo') periodo?: 'hoje' | 'semana' | 'mes',
    @Query('dataInicial') dataInicial?: string,
    @Query('dataFinal') dataFinal?: string,
    @Query('search') search?: string,
  ) {
    const filtros: MinhasFiltros = { status, categoriaId, periodo, dataInicial, dataFinal, search };
    const data = user.role === Role.PASSENGER
      ? await this.corrService.getResumoFiltradoComoPassageiro(user.sub, filtros)
      : await this.corrService.getResumoFiltradoComoMotorista(user.sub, filtros);
    return { success: true, data };
  }

  // RN-074 — Meu desempenho (taxa de aceitação, cancelamento e nota, 30 dias).
  @Get('minhas/desempenho')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Desempenho do motorista logado nos últimos 30 dias (aceitação, cancelamento, nota)' })
  async getMeuDesempenho(@CurrentUser('sub') userId: string) {
    const data = await this.corrService.getDesempenhoComoMotorista(userId);
    return { success: true, data };
  }

  // Menu do Motorista — Ganhos.
  @Get('minhas/ganhos')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Dashboard de ganhos do motorista logado (total/ticket médio/km/comparativos/por categoria/por serviço)' })
  @ApiQuery({ name: 'period', required: false, enum: ['today', 'week', 'month'] })
  async getMeusGanhos(
    @CurrentUser() user: RequestingUser & { sub: string },
    @Query('period') period?: 'today' | 'week' | 'month',
  ) {
    const data = await this.corrService.getResumoGanhosComoMotorista(user.sub, period);
    return { success: true, data };
  }

  // Equivalente administrativo de 'minhas/ganhos' — mesma agregação, motorista
  // escolhido por :id em vez de resolvido do JWT (consumido pela aba Ganhos
  // de motoristas/visualizar no Painel Master).
  @Get('motorista/:id/ganhos')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Dashboard de ganhos de um motorista específico (visão administrativa)' })
  @ApiQuery({ name: 'period', required: false, enum: ['today', 'week', 'month', 'custom'] })
  @ApiQuery({ name: 'dataInicial', required: false, description: 'ISO — obrigatório com period=custom' })
  @ApiQuery({ name: 'dataFinal', required: false, description: 'ISO — obrigatório com period=custom' })
  async getGanhosMotorista(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestingUser,
    @Query('period') period?: 'today' | 'week' | 'month' | 'custom',
    @Query('dataInicial') dataInicial?: string,
    @Query('dataFinal') dataFinal?: string,
  ) {
    if (period && !['today', 'week', 'month', 'custom'].includes(period)) throw new BadRequestException('period inválido — use today, week, month ou custom.');
    let intervalo: { desde?: Date; ate?: Date } | undefined;
    if (period === 'custom') {
      if (!dataInicial || !dataFinal) throw new BadRequestException('Período personalizado exige data inicial e final.');
      intervalo = periodoDaConsulta(dataInicial, dataFinal);
    }
    const data = await this.corrService.getResumoGanhosMotorista(id, user, period, intervalo);
    return { success: true, data };
  }

  // TELA-18/19/20 · F3-16 — status real do pagamento da própria corrida
  // (Pix com QR/copia-e-cola e validade do servidor, recusa com motivo).
  @Get(':id/pagamento')
  @Roles(Role.PASSENGER)
  @ApiOperation({ summary: 'Pagamento da corrida (passageiro dono)' })
  async pagamento(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.corrService.getPagamentoComoPassageiro(id, user.sub);
    return { success: true, data };
  }

  @Post(':id/pagamento/nova-tentativa')
  @Roles(Role.PASSENGER)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Nova tentativa de pagamento na mesma corrida após recusa (F3-13)' })
  async novaTentativaPagamento(
    @Param('id', ParseUUIDPipe) id: string, @Body() dto: NovaTentativaPagamentoDto, @CurrentUser() user: RequestingUser & { sub: string },
  ) {
    const data = await this.corrService.novaTentativaPagamento(id, user.sub, dto.metodo, dto.cartaoId ?? null);
    return { success: true, data };
  }

  @Post(':id/pagamento/pix/reemitir')
  @Roles(Role.PASSENGER)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Gerar novo Pix da corrida depois do vencimento (CAP-11)' })
  async reemitirPix(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.corrService.reemitirPixComoPassageiro(id, user.sub);
    return { success: true, data };
  }

  @Get(':id')
  @AllowAnyAuthenticated() // DRIVER/PASSENGER só a própria corrida (branch por role no service); admin travado no tenant
  @ApiOperation({ summary: 'Buscar corrida por ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser & { sub: string }) {
    if (user.role === Role.DRIVER) {
      const data = await this.corrService.findOneComoMotorista(id, user.sub);
      return { success: true, data };
    }
    // P-06: PASSENGER só vê a própria corrida (antes: qualquer corrida do tenant por UUID).
    if (user.role === Role.PASSENGER) {
      const data = await this.corrService.findOneComoPassageiro(id, user.sub);
      return { success: true, data };
    }
    const data = await this.corrService.findOne(id, user);
    return { success: true, data };
  }

  // RideActiveScreen (app passageiro) — dados seguros do motorista/veículo
  // pra exibir depois do aceite (nome, foto, avaliação, telefone, placa).
  // Nunca confia em passageiroId vindo do cliente — resolve pelo JWT e
  // confere posse da corrida dentro do service.
  @Get(':id/motorista')
  @Roles(Role.PASSENGER)
  @ApiOperation({ summary: 'Dados do motorista/veículo da corrida, pro passageiro' })
  async getMotoristaDaCorrida(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: { sub: string }) {
    const data = await this.corrService.getCorridaComoPassageiro(id, user.sub);
    return { success: true, data };
  }

  // TELA-32 / F6-01 — resumo reabrível da corrida finalizada para o motorista
  // (linhas que somam o total, cupom, % e modelo de cobrança, dinheiro/troco).
  // Motorista pelo JWT; só a própria corrida.
  @Get(':id/resumo-motorista')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Resumo financeiro da corrida finalizada, para o motorista dela' })
  async resumoMotorista(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: { sub: string }) {
    const data = await this.corrService.resumoComoMotorista(id, user.sub);
    return { success: true, data };
  }

  // POST /corridas/estimar (e /estimar/lote) vivem em CotacaoController
  // (corridas/cotacao/) — a estimativa passou a emitir cotação travada (RN-041).

  // P1-08 / RN-069 — recibo detalhado montado no servidor (composição do valor
  // a partir do que o fechamento gravou). Passageiro/motorista só da própria
  // corrida; administração travada no tenant (ReciboCorridaService).
  @Get(':id/recibo')
  @Roles(Role.PASSENGER, Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Recibo detalhado da corrida finalizada' })
  async recibo(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.reciboService.obter(id, user);
    return { success: true, data };
  }

  @Post(':id/recibo/email')
  @Roles(Role.PASSENGER)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiOperation({ summary: 'Reenvia o recibo ao e-mail do passageiro' })
  async reenviarRecibo(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.reciboService.reenviarAoPassageiro(id, user);
    return { success: true, message: 'Recibo enviado', data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.PASSENGER)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Solicitar corrida' })
  async create(
    @Body() dto: CreateCorridaDto,
    @CurrentUser() user: RequestingUser & { sub: string },
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    // RN-051 / T-04 — a chave do app (uuid por tentativa de solicitar) faz o
    // retry depois de uma queda de rede devolver a MESMA corrida.
    const chave = idempotencyKey?.trim();
    if (chave && !/^[A-Za-z0-9_.:-]{8,200}$/.test(chave)) throw new BadRequestException('Idempotency-Key inválida');
    const data = await this.corrService.create(dto, user, chave || undefined);
    // Cartão: resultado real da pré-autorização (GARANTIDO → busca; RECUSADO →
    // tela de falha com nova tentativa na mesma corrida). Pix é pós-pago (D3):
    // nada a pagar agora — o QR chega no fim da corrida.
    const payment = dto.pagamentoMetodo === PagamentoMetodo.CARTAO_CREDITO || dto.pagamentoMetodo === PagamentoMetodo.CARTAO_DEBITO
      ? await this.paymentsService.findByRideId(data.id) : null;
    const pagamento = payment ? { status: payment.status, motivoRecusa: payment.status === 'RECUSADO' ? payment.ultimoErro : null } : null;
    return { success: true, message: 'Corrida solicitada com sucesso', data, pagamento };
  }

  @Patch(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Corrigir metadados de exibição da corrida (distância/duração) — administrativo, escopo de tenant' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCorridaDto,
    @CurrentUser() user: RequestingUser & { sub: string },
  ) {
    const data = await this.corrService.update(id, dto, user);
    return { success: true, message: 'Corrida atualizada', data };
  }

  @Patch(':id/aceitar')
  @Roles(Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Motorista aceita a corrida' })
  async aceitar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AceitarCorridaDto,
    @CurrentUser() user: RequestingUser & { sub: string },
  ) {
    const data = await this.corrService.aceitar(id, dto.motoristaId, dto.veiculoId, dto.latitude, dto.longitude, user, dto.confirmarServicos);
    return { success: true, message: 'Corrida aceita', data };
  }

  // Missão Enterprise Gold (achado C2 — Regras Operacionais,
  // `exigirConfirmacaoPassageiro`) — confirmação real do passageiro antes do
  // embarque; sem ela, CorridasService.iniciar() (Estado 04) bloqueia.
  @Patch(':id/confirmar-servico-passageiro')
  @Roles(Role.PASSENGER, Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Passageiro confirma o(s) serviço(s) anexado(s) que exigem confirmação antes do embarque' })
  async confirmarServicoPassageiro(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestingUser & { sub: string },
  ) {
    const data = await this.corrService.confirmarServicoPassageiro(id, user);
    return { success: true, message: 'Serviço confirmado', data };
  }

  // Missão Enterprise Gold (achado C2 — Regras Operacionais,
  // `exigirAprovacaoOperacional`) — workflow real PENDENTE→APROVADA/REJEITADA
  // antes do despacho automático rodar.
  @Patch(':id/aprovacao-operacional')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Aprova ou rejeita a corrida pendente de aprovação operacional (algum serviço anexado exige)' })
  async aprovacaoOperacional(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AprovarOperacionalDto,
    @CurrentUser() user: RequestingUser & { sub: string },
  ) {
    const data = await this.corrService.aprovarOperacional(id, dto.aprovar, dto.motivo, user);
    return { success: true, message: dto.aprovar ? 'Corrida aprovada — despacho liberado' : 'Corrida rejeitada', data };
  }

  // Card 02 — Mensagem Rápida (unidirecional, ver CreateCorridaMensagens).
  @Patch(':id/mensagem-rapida')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Motorista envia uma mensagem rápida pro passageiro (Estou chegando / etc.)' })
  async mensagemRapida(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MensagemRapidaDto,
    @CurrentUser() user: RequestingUser & { sub: string },
  ) {
    const data = await this.corrService.enviarMensagemRapida(id, user.sub, dto.texto);
    return { success: true, message: 'Mensagem enviada', data };
  }

  // Split 2 — Recusar a OFERTA (antes de aceitar), não cancelar a corrida já
  // aceita — só remove o motorista logado da lista de convocados; em
  // OFERTA_ABERTA os demais continuam podendo aceitar normalmente.
  @Patch(':id/recusar')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Motorista recusa a oferta de corrida (remove só ele dos convocados)' })
  async recusar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.corrService.recusarComoMotorista(id, user.sub);
    return { success: true, message: 'Oferta recusada', data };
  }

  @Patch(':id/iniciar')
  @Roles(Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  // P0-20 — junto com o limite de erros por PIN (embarque-pin.ts), barra a força bruta.
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Iniciar corrida — exige PIN/código de embarque quando a corrida nasceu numa Área de Risco que os exige' })
  async iniciar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: IniciarCorridaDto, @CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.corrService.iniciar(id, user, dto?.pin, dto?.codigoEmbarque);
    return { success: true, message: 'Corrida iniciada', data };
  }

  @Patch(':id/status')
  @Roles(Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Atualizar status da corrida (transições intermediárias: a caminho / chegou)' })
  async atualizarStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AtualizarStatusDto,
    @CurrentUser() requester: RequestingUser & { sub: string },
  ) {
    const data = await this.corrService.atualizarStatus(id, body.status, requester, body.latitude, body.longitude);
    return { success: true, message: 'Status atualizado', data };
  }

  // Dinâmica de paradas — sub-estado dentro de EM_ANDAMENTO (não um
  // CorridaStatus novo, ver corrida.entity.ts). Duas etapas por parada,
  // mesmo espírito do "CHEGUEI"/"Iniciar" no embarque: chegar() marca que o
  // motorista está na parada; concluir() libera a próxima parada (ou o
  // destino final, se essa era a última).
  @Patch(':id/paradas/:index/chegar')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Marca chegada numa parada intermediária da corrida' })
  async chegarNaParada(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('index', ParseIntPipe) index: number,
    @CurrentUser() user: RequestingUser & { sub: string },
  ) {
    const data = await this.corrService.chegarNaParada(id, index, user);
    return { success: true, message: 'Chegada na parada registrada', data };
  }

  @Patch(':id/paradas/:index/concluir')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Conclui uma parada intermediária e libera a próxima etapa da corrida' })
  async concluirParada(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('index', ParseIntPipe) index: number,
    @CurrentUser() user: RequestingUser & { sub: string },
  ) {
    const data = await this.corrService.concluirParada(id, index, user);
    return { success: true, message: 'Parada concluída', data };
  }

  @Patch(':id/finalizar')
  @Roles(Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Finalizar corrida' })
  async finalizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FinalizarCorridaDto,
    @CurrentUser() user: RequestingUser & { sub: string },
  ) {
    const data = await this.corrService.finalizar(id, dto.distanciaKm ?? 0, dto.duracaoMinutos ?? 0, 0, dto.pedagios, dto.taxaEspera, user);
    return { success: true, message: 'Corrida finalizada', data };
  }

  // RN-064 / TELA-31 — motorista registra "recebi" (com troco) ou "passageiro
  // não pagou" numa corrida em dinheiro já finalizada. Motorista pelo JWT.
  @Patch(':id/dinheiro')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Motorista confirma o recebimento em dinheiro (troco no servidor) ou registra que o passageiro não pagou' })
  async confirmarDinheiro(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmarDinheiroDto,
    @CurrentUser() user: RequestingUser & { sub: string },
  ) {
    const data = await this.corrService.confirmarDinheiroComoMotorista(id, user.sub, dto);
    return { success: true, message: dto.recebido ? 'Recebimento confirmado' : 'Registrado: passageiro não pagou', data };
  }

  // RN-064 — a franquia (ou a Matriz) registra o acerto da dívida do passageiro.
  @Patch(':id/dinheiro/regularizar')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Regulariza a dívida de uma corrida em dinheiro que o passageiro não pagou' })
  async regularizarDinheiro(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.corrService.regularizarDinheiro(id, user);
    return { success: true, message: 'Dívida regularizada', data };
  }

  // "Excluir do histórico" (Histórico do Passageiro) — soft-hide, nunca
  // apaga a corrida de verdade (continua intacta pro financeiro/motorista/
  // auditoria, ver hiddenByPassengerAt na entidade).
  @Patch(':id/ocultar-historico')
  @Roles(Role.PASSENGER)
  @ApiOperation({ summary: 'Passageiro remove a corrida da PRÓPRIA listagem de histórico (soft-hide, nunca apaga o registro real)' })
  async ocultarHistorico(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser & { sub: string }) {
    await this.corrService.ocultarComoPassageiro(user.sub, id);
    return { success: true, message: 'Corrida removida do seu histórico' };
  }

  // RN-055 — taxa que o cancelamento cobraria agora (o app mostra antes de
  // confirmar). Mesma posse do cancelar.
  @Get(':id/taxa-cancelamento')
  @Roles(Role.PASSENGER, Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Taxa de cancelamento da corrida agora (categoria, status e tempo desde o aceite)' })
  async taxaCancelamento(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestingUser & { sub: string },
  ) {
    const data = await this.corrService.consultarTaxaCancelamento(id, user);
    return { success: true, data };
  }

  @Patch(':id/cancelar')
  @Roles(Role.PASSENGER, Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Cancelar corrida — PASSENGER só a própria, DRIVER só a atribuída, admin no tenant' })
  async cancelar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelarCorridaDto,
    @CurrentUser() user: RequestingUser & { sub: string },
  ) {
    const data = await this.corrService.cancelar(id, dto.motivo, dto.descricao, user);
    return { success: true, message: 'Corrida cancelada', data };
  }

  // Estado 10 — Avaliação do Passageiro pelo motorista.
  @Patch(':id/avaliar')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Motorista avalia o passageiro ao final da corrida (1–5)' })
  async avaliar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AvaliarPassageiroDto,
    @CurrentUser() user: RequestingUser & { sub: string },
  ) {
    // F7-05: mesma regra e mesma fonte do POST /ratings (target=PASSENGER) —
    // antes esta rota gravava só na corrida e recalculava a nota por conta
    // própria, sobrescrevendo a média calculada pela tabela ratings.
    await this.ratingsService.create({ rideId: id, target: RatingTarget.PASSENGER, score: dto.score, comment: dto.comentario, tags: dto.tags }, user);
    const data = await this.corrService.findOne(id);
    return { success: true, message: 'Avaliação registrada', data };
  }

  // Painel Master — linha do tempo completa do ciclo operacional.
  @Get(':id/eventos')
  @AllowAnyAuthenticated() // listarEventos(id, user): P-06 restringe DRIVER/PASSENGER à própria corrida
  @ApiOperation({ summary: 'Linha do tempo de eventos operacionais da corrida (oferta→aceite→chegada→início→andamento→finalização)' })
  async eventos(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.corrService.listarEventos(id, user);
    return { success: true, data };
  }
}
