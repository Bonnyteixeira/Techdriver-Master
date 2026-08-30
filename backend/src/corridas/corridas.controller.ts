import {
  Controller, Get, Post, Patch, Body, Param, Query,
  UseGuards, ParseUUIDPipe, ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsEnum, IsOptional, IsString, IsNumber, IsUUID, Min, Max, MaxLength } from 'class-validator';
import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { CorridasService, RequestingUser, scopedTenantId, readScopeOrDeny, MinhasFiltros } from './corridas.service';
import { CreateCorridaDto } from './dto/create-corrida.dto';
import { UpdateCorridaDto } from './dto/update-corrida.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AllowAnyAuthenticated } from '../common/decorators/allow-any-authenticated.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { CorridaStatus, CancelamentoMotivo, PagamentoMetodo } from './entities/corrida.entity';
import { CorridaMensagemTexto } from './entities/corrida-mensagem.entity';
import { PaymentsService } from '../payments/payments.service';

class AceitarCorridaDto {
  @ApiProperty() @IsUUID() motoristaId: string;
  @ApiProperty() @IsUUID() veiculoId: string;
  // Card 02 — posição real do motorista no momento do aceite (best-effort;
  // ausente quando o app ainda não tem permissão de localização concedida —
  // nunca bloqueia o aceite por isso).
  @ApiPropertyOptional() @IsOptional() @IsNumber() latitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() longitude?: number;
}

class MensagemRapidaDto {
  @ApiProperty({ enum: CorridaMensagemTexto }) @IsEnum(CorridaMensagemTexto) texto: CorridaMensagemTexto;
}

class FinalizarCorridaDto {
  // TD-A09: bounds de sanidade no DTO (o teto real é server-side, contra a
  // linha reta do trajeto — ver CorridasService.limitarDistanciaDuracao).
  @ApiProperty() @IsNumber() @Min(0) @Max(100_000) distanciaKm: number;
  @ApiProperty() @IsNumber() @Min(0) @Max(100_000) duracaoMinutos: number;
  // C-09 (hardening): `valorTotal` NÃO entra mais no DTO. O servidor sempre
  // recalcula o valor final pelo PricingEngine (tarifa do tenant/categoria +
  // acréscimo dinâmico + serviços + pedágio/taxa capados) — o valor do app
  // nunca foi fonte de verdade, só ia pro rastro como `valorInformado`.
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) pedagios?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) taxaEspera?: number;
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
}

class EstimarParadaDto {
  @ApiProperty() @IsNumber() lat: number;
  @ApiProperty() @IsNumber() lng: number;
}

// Tela de Solicitar Corrida (app passageiro) — estimativa ANTES de criar a
// corrida. Só coordenadas: nenhum campo de identidade do passageiro
// (tenantId/categoriaId/serviços já bastam pra calcular, sem precisar saber
// QUEM está pedindo).
class EstimarCorridaDto {
  @ApiProperty() @IsUUID() tenantId: string;
  @ApiProperty() @IsNumber() origemLat: number;
  @ApiProperty() @IsNumber() origemLng: number;
  @ApiProperty() @IsNumber() destinoLat: number;
  @ApiProperty() @IsNumber() destinoLng: number;
  @ApiPropertyOptional({ type: [EstimarParadaDto] }) @IsOptional() paradas?: EstimarParadaDto[];
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoriaId?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsUUID('4', { each: true }) serviceOptionIds?: string[];
  // Aplica o desconto na pré-visualização (Solicitar Corrida). Código
  // inválido/expirado aqui nunca bloqueia a estimativa — só cai pro valor
  // cheio (ver CorridasService.estimarCorrida / cupomMensagem na resposta).
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) cupomCodigo?: string;
}

@ApiTags('Corridas')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('corridas')
@Controller('corridas')
export class CorridasController {
  constructor(
    private readonly corrService: CorridasService,
    private readonly paymentsService: PaymentsService,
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
    @Query('status') status?: CorridaStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    // DRIVER nunca controla motoristaId por query string aqui — GET / não tem
    // @Roles (é a listagem administrativa geral) mas se um motorista logado
    // chamar, só pode ver as próprias corridas. Ver GET /corridas/minhas pra
    // trilha dedicada do app (mesmo resultado, sem depender do cliente se
    // comportar bem).
    if (user.role === Role.DRIVER) {
      const result = await this.corrService.findMinhas(user.sub, { status }, +page, +limit);
      return { success: true, ...result };
    }
    const result = await this.corrService.findAll(user, tenantId, passageiroId, motoristaId, status, +page, +limit);
    return { success: true, ...result };
  }

  @Get('stats')
  // 3ª passada (red-team): `stats` expõe receitaTotal (SUM valor_total do
  // tenant) — dado comercial. Sem @Roles, um PASSENGER/DRIVER lia a receita da
  // franquia. Restrito a papéis administrativos (mesmo conjunto de PATCH /:id).
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Estatísticas de corridas' })
  async getStats(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.corrService.getStats(readScopeOrDeny(user, tenantId));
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
    const scopedId = readScopeOrDeny(user, tenantId);
    const data = await this.corrService.getHeatmapData({ tenantId: scopedId, dataInicial, dataFinal, status });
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
  @ApiQuery({ name: 'period', required: false, enum: ['today', 'week', 'month'] })
  async getGanhosMotorista(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestingUser,
    @Query('period') period?: 'today' | 'week' | 'month',
  ) {
    const data = await this.corrService.getResumoGanhosMotorista(id, user, period);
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

  // Rota de UM segmento fixo — precisa vir antes de qualquer coisa que possa
  // colidir por engano; POST aqui não conflita com o POST() base (verbos
  // diferentes de path), mas mantém o mesmo cuidado documentado no resto do
  // projeto.
  @Post('estimar')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.PASSENGER)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({ summary: 'Estimar distância/tempo/valor ANTES de solicitar (BR-RIDE-024 — recalculado a cada mudança de categoria/serviços)' })
  async estimar(@Body() dto: EstimarCorridaDto, @CurrentUser() user: RequestingUser & { sub?: string }) {
    // C-07 (hardening): papéis franquia (PASSENGER/TENANT_ADMIN/MANAGER) só
    // estimam no PRÓPRIO tenant — o `tenantId` do corpo é ignorado. Antes, um
    // passageiro passava qualquer tenantId e enumerava a estratégia de preço de
    // outra franquia. Só papéis Matriz escolhem o tenant alvo.
    const tenantId = scopedTenantId(user, dto.tenantId) ?? dto.tenantId;
    // Cupom: nesta pré-visualização (antes de existir uma corrida) o
    // `Passageiro.id` ainda não foi resolvido do JWT aqui no controller — o
    // desconto geral (elegibilidade/tenant/categoria/limite total) ainda é
    // aplicado; só o check de limiteUsoPorUsuario fica pra a validação
    // AUTORITATIVA em create()/finalizar() (que sempre resolvem o passageiro
    // real). Nunca superestima: se o limite por usuário for o único motivo
    // de recusa, o pior caso aqui é mostrar um desconto que create() rejeita
    // em seguida com uma mensagem clara — nunca o contrário.
    const data = await this.corrService.estimarCorrida({ ...dto, tenantId });
    return { success: true, data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.PASSENGER)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Solicitar corrida' })
  async create(@Body() dto: CreateCorridaDto, @CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.corrService.create(dto, user);
    // Pix — o app precisa do QR/payload pra mostrar a cobrança e aguardar
    // confirmação; os outros métodos não têm nada aqui (Cartão já veio
    // aprovado/recusado, Dinheiro/Carteira nunca criam Payment).
    const payment = dto.pagamentoMetodo === PagamentoMetodo.PIX ? await this.paymentsService.findByRideId(data.id) : null;
    const pagamento = payment ? { status: payment.status, pixQrCode: payment.pixQrCode ?? null, pixPayload: payment.pixPayload ?? null } : null;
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
    const data = await this.corrService.aceitar(id, dto.motoristaId, dto.veiculoId, dto.latitude, dto.longitude, user);
    return { success: true, message: 'Corrida aceita', data };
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
  @ApiOperation({ summary: 'Iniciar corrida' })
  async iniciar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.corrService.iniciar(id, user);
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
    const data = await this.corrService.finalizar(id, dto.distanciaKm, dto.duracaoMinutos, 0, dto.pedagios, dto.taxaEspera, user);
    return { success: true, message: 'Corrida finalizada', data };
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
    const data = await this.corrService.avaliarComoMotorista(id, user.sub, dto.score, dto.comentario);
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
