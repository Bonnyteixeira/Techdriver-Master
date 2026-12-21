import { Inject, Injectable, Logger, NotFoundException, BadRequestException, ForbiddenException, ConflictException, Optional } from '@nestjs/common';
import { VOICE_PROXY_PROVIDER, VoiceProxyProvider } from './voz/voice-proxy.provider';
import { TenantReadinessService } from '../tenants/tenant-readiness.service';
import { ProgressaoService } from '../progressao/progressao.service';
import { aplicarDescontoComissao } from '../progressao/progressao.regras';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Brackets, In, IsNull, LessThanOrEqual, Not, Raw, Repository, SelectQueryBuilder } from 'typeorm';
import { DISPATCH_FOLLOWUP_QUEUE } from '../queue/queue.module';
import { janelaBuscaSeg, ondaDevida, particionarConvocados, raioDaOnda, segundosRestantesOferta, totalExpansoes } from './despacho-janela';
import { Corrida, CorridaStatus, CancelamentoMotivo, PagamentoMetodo, PagamentoStatus } from './entities/corrida.entity';
import {
  STATUS_REDESPACHO, TaxaCancelamento, calcularTaxaCancelamento, calcularTaxaEspera, deveRedespachar, motivosPermitidos,
  noShowLiberadoEm, toleranciaEsperaMin, chegadaNoEmbarque,
} from './cancelamento-politica';
import { CorridaMensagem, CorridaMensagemTexto, CORRIDA_MENSAGEM_LABEL } from './entities/corrida-mensagem.entity';
import { CreateCorridaDto } from './dto/create-corrida.dto';
import { assertParadasDentroDoLimite } from './paradas.util';
import { CotacaoService } from './cotacao/cotacao.service';
import {
  distanciaDaTrilha, trilhaUtilizavel, tetoDistanciaKm, FonteDistanciaFechamento, PontoTrilha, ResultadoTrilha,
  TETO_ABSOLUTO_KM, TETO_DURACAO_MIN,
} from './fechamento/medicao-trajeto';
import {
  CriterioValorFinal, trajetoDentroDaCotacao, dinamicaDaCotacao, pedagioValidado, PEDAGIO_MAXIMO_PADRAO,
} from './fechamento/valor-final';
import { RotaEstimativaService, estimativaLinhaReta, etaChegadaMotorista, EtaMotorista } from './cotacao/rota-estimativa.service';
import { assertAntecedencia, lerConfigAgendamento } from './agendamento-regras';
import { UpdateCorridaDto } from './dto/update-corrida.dto';
import { RideOfferDto } from './dto/ride-offer.dto';
import { RideAcceptedDto } from './dto/ride-accepted.dto';
import { RidePassengerViewDto } from './dto/ride-passenger-view.dto';
import { Motorista, MotoristaSatus, MotoristaOnlineStatus } from '../motoristas/entities/motorista.entity';
import { User } from '../users/entities/user.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Veiculo, VeiculoStatus } from '../veiculos/entities/veiculo.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { SettlementOutbox, SettlementOutboxStatus } from './entities/settlement-outbox.entity';
import { calcularValorServicoPersonalizado } from '../custom-services/custom-service-pricing';
import {
  servicoExigeConfirmacaoMotorista, servicoExigeConfirmacaoPassageiro, servicoExigeObservacao,
  servicoExigeUpload, servicoExigeAprovacaoOperacional, calcularMultaCancelamento,
} from '../custom-services/custom-service-operational-rules';
import { EmailService } from '../email/email.service';
import { ReciboCorridaService } from './recibo-corrida.service';
import { montarResumoMotorista, ResumoMotorista } from './fechamento/resumo-motorista';
import { PricingRulesService } from '../pricing-rules/pricing-rules.service';
import { CategoryPricingEngine } from '../pricing-engine/category-pricing.engine';
import { BillingPlansService } from '../billing-plans/billing-plans.service';
import { TenantsService } from '../tenants/tenants.service';
import { ADMIN_ROLES, MASTER_ROLES, Role } from '../roles/roles.enum';
import { DispatchService, EffectiveDispatchConfig } from '../dispatch/dispatch.service';
import { haversineKm } from '../common/utils/haversine.util';
import { DynamicFaresService } from '../dynamic-fares/dynamic-fares.service';
import { GeofenceRulesService } from '../geofences/geofence-rules.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TrackingService } from '../tracking/tracking.service';
import { EventsGateway } from '../events/events.gateway';
import { RideEventsService } from '../ride-events/ride-events.service';
import { deterministicUuid } from '../common/utils/deterministic-uuid.util';
import { WalletsService } from '../wallets/wallets.service';
import { WalletOwnerType } from '../wallets/entities/wallet.entity';
import { TransactionType } from '../wallets/entities/wallet-transaction.entity';
import { OperationalRulesService } from '../operational-rules/operational-rules.service';
import { SettingsService } from '../settings/settings.service';
import { MotoristasService } from '../motoristas/motoristas.service';
import { EfeitoPagamento, PaymentsService, SituacaoCobrancaCorrida } from '../payments/payments.service';
import { IdempotencyKey } from '../payments/entities/idempotency-key.entity';
import { MetodosCorridaService } from '../payment-providers/metodos-corrida.service';
import { PaymentMethod as GatewayPaymentMethod, PaymentStatus as GatewayPaymentStatus, ReferenciaPagamento } from '../payments/entities/payment.entity';
import { MarketingService } from '../marketing/marketing.service';
import { Rating, RatingTarget } from '../ratings/entities/rating.entity';
import { CuponsService } from '../cupons/cupons.service';
import { SecurityRiskArea, RiskAreaActions } from '../security/entities/security-risk-area.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MetricsService } from '../observability/metrics.service';
import { StorageService } from '../storage/storage.service';
import { validateChatAttachment } from '../common/validators/safe-chat-attachment.util';
import { executarComoTenant } from '../common/rls/rls-context';
import {
  PIN_MAX_TENTATIVAS, conferirEmbarque, embarqueParaPassageiro, gerarPinEmbarque, gerarCodigoEmbarque as gerarCodigoEmbarqueSeguro,
  semSegredosDeEmbarque,
} from './embarque-pin';

// Split 2 — estimativa de velocidade média urbana pra converter distância
// (haversine, sem roteamento real — mesma técnica já usada em
// DispatchService.resolve()) em tempo estimado no card de oferta. Não existe
// integração de rotas reais (Google Directions) no backend hoje; documentado
// como estimativa, nunca exibido como tempo exato.
const VELOCIDADE_MEDIA_URBANA_KMH = 30;
const kmParaMinutos = (km: number) => Math.round((km / VELOCIDADE_MEDIA_URBANA_KMH) * 60);

const DIAS_SEMANA_ISO = ['', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];

// Filtros do Histórico do Motorista (GET /corridas/minhas e
// .../minhas/resumo-periodo) — busca inteligente + filtros avançados da tela
// reescrita. `periodo` só é usado quando `dataInicial`/`dataFinal` não vêm
// (ver CorridasService.resolveDateRange) — "Personalizado" no app sempre
// manda data explícita.
/** Período do resumo de ganhos — 'custom' usa o intervalo informado (painel: data personalizada). */
export type PeriodoGanhos = 'today' | 'week' | 'month' | 'custom';

/**
 * Filtros extras da listagem administrativa (Painel → Corridas). Presente só
 * quando a chamada vem de GET /corridas; nesse caso a resposta também traz os
 * nomes já resolvidos (passageiro/motorista/categoria), pra tela não precisar
 * baixar listas inteiras de pessoas só pra mostrar um nome.
 */
export interface ListagemCorridasFiltros {
  /** Código (início do id), nome do passageiro ou do motorista. */
  busca?: string;
  /** Trecho de endereço (origem ou destino) — ex.: cidade ou bairro. */
  endereco?: string;
  categoriaId?: string;
}

/** Escapa curingas do LIKE pra o texto digitado valer literalmente. */
const likeLiteral = (s: string) => `%${s.trim().replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

export interface MinhasFiltros {
  status?: CorridaStatus;
  categoriaId?: string;
  periodo?: 'hoje' | 'semana' | 'mes';
  dataInicial?: string;
  dataFinal?: string;
  search?: string;
}

// Rótulo pro "cancelada por" da notificação ao motorista — mesmo conjunto de
// valores já usado como label em analytics.service.ts, só reaproveitado aqui.
const CANCELAMENTO_MOTIVO_LABEL: Record<CancelamentoMotivo, string> = {
  [CancelamentoMotivo.PASSAGEIRO_CANCELOU]: 'Passageiro',
  [CancelamentoMotivo.MOTORISTA_CANCELOU]: 'Motorista',
  [CancelamentoMotivo.TEMPO_ESGOTADO]: 'Tempo esgotado',
  [CancelamentoMotivo.PROBLEMA_TECNICO]: 'Problema técnico',
  [CancelamentoMotivo.MOTORISTA_NAO_ENCONTRADO]: 'Motorista não encontrado',
  [CancelamentoMotivo.PASSAGEIRO_AUSENTE]: 'Passageiro ausente',
  [CancelamentoMotivo.FRANQUIA_SUSPENSA]: 'Franquia suspensa/bloqueada',
  [CancelamentoMotivo.REJEITADA_OPERACIONALMENTE]: 'Aprovação operacional rejeitada',
  [CancelamentoMotivo.PAGAMENTO_RECUSADO]: 'Pagamento recusado',
};

// Missão Enterprise Gold Final (achado M) — anexos de Serviços Personalizados
// enviados como data: URL (mesmo padrão de complaints/lost-found no app) são
// validados e movidos pro StorageService aqui; mesmo limite default já usado
// em Central de Comunicação (messaging.service.ts) na ausência de config
// própria por tenant — não existe (ainda) um "limite de MB" configurável
// pra Serviços Personalizados.
const CORRIDA_ANEXO_MAX_BYTES = 10 * 1024 * 1024;

// Split 2 — badge "Cliente Frequente" no Card de Oferta de Corrida. Limiar de
// negócio simples e documentado — nunca fabricado por corrida, sempre lido
// de Passageiro.totalRides (contador real, incrementado só em finalizar()).
const CLIENTE_FREQUENTE_MIN_CORRIDAS = 20;

// Estado 05 (Aguardando Passageiro) — chave da mesma configuração já editada
// em Painel Master > Corridas > Configurações ("Tempo Máximo de Espera"),
// persistida por tenant via SettingsService (settingsService.update no
// frontend, chave CORRIDAS_CONFIG). Lida aqui pra devolver o valor real da
// franquia no RideAcceptedDto — antes disso o app nunca tinha acesso a essa
// configuração e usava 5min fixo em WaitingPassengerCard.tsx.
const CORRIDAS_CONFIG_SETTINGS_KEY = 'CORRIDAS_CONFIG';
const TEMPO_ESPERA_GRATUITO_PADRAO_MIN = 5;
// RN-064 — limite de dívida do motorista (R$) quando a franquia não configurou.
export const LIMITE_DIVIDA_MOTORISTA_PADRAO = 200;
// F6-01 — código do 409 de finalizar() numa corrida já fechada (retry = sucesso no app).
export const CORRIDA_JA_FINALIZADA = 'CORRIDA_JA_FINALIZADA';
// RN-064 — teto de sanidade do valor recebido em espécie além do total.
const DINHEIRO_TROCO_MAXIMO = 500;
// Estado 02 (Corrida Aceita) — quanto tempo o card fica visível antes de
// recolher sozinho (mapa + botões flutuantes). Mesma configuração por tenant
// de CORRIDAS_CONFIG, chave `tempoCardAceitoSegundos` — antes disso era fixo
// em CARD_VISIBLE_MS=6000 dentro de RideAcceptedContainer.tsx no mobile.
const TEMPO_CARD_ACEITO_PADRAO_SEG = 6;

export interface RequestingUser {
  tenantId?: string;
  role: Role;
}

// P7 (hardening — certificação nacional): achado CRÍTICO real por teste de
// isolamento multi-tenant contra a API viva — findAll/findOne não recebiam
// o requester nem escopavam por tenant, então `tenantId` na query string era
// 100% controlado pelo cliente (um TENANT_ADMIN da Franquia A conseguia
// listar/ler corridas de qualquer outra franquia, inclusive por IDOR direto
// via GET /corridas/:id). Mesmo padrão já usado corretamente em
// VeiculosService/PassageirosService.
// 3ª passada (red-team): usa ADMIN_ROLES (não só MASTER_ROLES) — alinhado ao
// resto do projeto (dispatch, custom-services, notification-campaigns, e os
// próprios sub-controllers de agendadas/ocorrências). Antes, papéis funcionais
// da Matriz (FINANCIAL_ADMIN/SUPPORT_ADMIN/AUDITOR_ADMIN) recebiam a rede
// inteira em GET /corridas (via fallback `?? undefined`) mas 403 em
// GET /corridas/:id e /:id/eventos — inconsistência. Agora: papéis Matriz
// escolhem o tenant via ?tenantId= (ou rede toda se omitirem) de forma
// consistente em leitura; papéis franquia continuam travados no próprio tenant.
export function scopedTenantId(requester: RequestingUser, tenantId?: string): string | undefined {
  return ADMIN_ROLES.includes(requester.role) ? tenantId : (requester.tenantId ?? undefined);
}

// 3ª passada (red-team): variante fail-CLOSED de scopedTenantId para leituras
// que agregam dados (stats/heatmap/status-operacional). Papel Matriz escolhe o
// tenant (ou rede toda); papel de franquia SEM tenantId é rejeitado em vez de
// receber a agregação global via fallback silencioso.
export function readScopeOrDeny(requester: RequestingUser, tenantIdParam?: string): string | undefined {
  if (ADMIN_ROLES.includes(requester.role)) return tenantIdParam || undefined;
  if (requester.tenantId) return requester.tenantId;
  throw new ForbiddenException('Usuário sem operação vinculada não pode consultar corridas');
}

function assertTenantAccess(resourceTenantId: string, requester: RequestingUser): void {
  if (ADMIN_ROLES.includes(requester.role)) return;
  if (resourceTenantId !== requester.tenantId) {
    throw new ForbiddenException('Acesso negado a corrida de outro tenant');
  }
}

// Ordem canônica do ciclo de vida (ver CLAUDE.md). MOTORISTA_ACEITO, EM_ANDAMENTO,
// FINALIZADA e CANCELADA só podem ser atingidos pelos endpoints dedicados
// (aceitar/iniciar/finalizar/cancelar), que aplicam efeitos colaterais obrigatórios
// (cálculo de tarifa/comissão, e-mails, motoristaId). PATCH /:id/status (atualizarStatus)
// é de uso genérico só para os estados de transição "sem efeito colateral" abaixo.
const LIFECYCLE_ORDER = [
  CorridaStatus.SOLICITADA,
  CorridaStatus.AGUARDANDO_PAGAMENTO,
  CorridaStatus.BUSCANDO_MOTORISTA,
  CorridaStatus.MOTORISTA_ACEITO,
  CorridaStatus.MOTORISTA_A_CAMINHO,
  CorridaStatus.MOTORISTA_CHEGOU,
  CorridaStatus.EM_ANDAMENTO,
  CorridaStatus.FINALIZADA,
];
// EST-02 — BUSCANDO_MOTORISTA saiu daqui: só iniciarDespacho() entra em busca
// (depois do pagamento/aprovação, gravando despacho_iniciado_at); o PATCH
// genérico pulava a cobrança e o relógio da janela.
const GENERIC_STATUS_TARGETS = [CorridaStatus.MOTORISTA_A_CAMINHO, CorridaStatus.MOTORISTA_CHEGOU];

// C-06 (hardening): teto de paginação — mesmo padrão já aplicado em
// Motoristas/Veículos/Passageiros. Sem isto, `?limit=999999` era honrado ao
// pé da letra (extração da base inteira do tenant + custo de banco).
const MAX_PAGE_LIMIT = 100;
const DEFAULT_PAGE_LIMIT = 20;
function safePageLimit(limit: unknown): number {
  const n = Number(limit);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_PAGE_LIMIT;
  return Math.min(Math.floor(n), MAX_PAGE_LIMIT);
}
function safePage(page: unknown): number {
  const n = Number(page);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.floor(n);
}

// Gate Cercas Geográficas — normaliza um par lat/lng (que chega como number,
// string do driver do Postgres, ou null) em Ponto, ou null se incompleto.
function geoPonto(lat?: number | string | null, lng?: number | string | null): { lat: number; lng: number } | null {
  const la = lat == null ? NaN : Number(lat);
  const ln = lng == null ? NaN : Number(lng);
  return Number.isFinite(la) && Number.isFinite(ln) ? { lat: la, lng: ln } : null;
}

const OCUPADO_STATUSES = [
  CorridaStatus.MOTORISTA_ACEITO,
  CorridaStatus.MOTORISTA_A_CAMINHO,
  CorridaStatus.MOTORISTA_CHEGOU,
  CorridaStatus.EM_ANDAMENTO,
];

// P0-08 — status de onde iniciarDespacho() pode partir (a corrida ainda não
// começou a busca). Qualquer outro status = já despachada ou encerrada.
// EST-07 — AGUARDANDO_PAGAMENTO: cartão pré-autorizado, segue pra busca.
const STATUS_PRE_DESPACHO = [CorridaStatus.SOLICITADA, CorridaStatus.AGUARDANDO_PAGAMENTO];

// TD-M16: um passageiro só pode ter UMA corrida em curso por vez. Estes são os
// status não-terminais — se o passageiro já tem uma corrida em qualquer um
// deles, uma nova solicitação é recusada (409).
// RN-051 / T-04 — escopo da Idempotency-Key de POST /corridas.
export const IDEMPOTENCIA_CRIAR_CORRIDA = 'CORRIDA_CREATE';
// F3-13 — prazo para o passageiro tentar outro cartão/Pix depois de uma recusa;
// passado, a corrida é cancelada (PAGAMENTO_RECUSADO) pelo worker de pagamentos.
export const PAGAMENTO_RECUSADO_JANELA_MIN = 10;

const STATUS_ATIVOS_PASSAGEIRO = [
  CorridaStatus.SOLICITADA,
  CorridaStatus.AGUARDANDO_PAGAMENTO,
  CorridaStatus.BUSCANDO_MOTORISTA,
  CorridaStatus.MOTORISTA_ACEITO,
  CorridaStatus.MOTORISTA_A_CAMINHO,
  CorridaStatus.MOTORISTA_CHEGOU,
  CorridaStatus.EM_ANDAMENTO,
];

@Injectable()
export class CorridasService {
  private readonly logger = new Logger(CorridasService.name);

  constructor(
    @InjectRepository(Corrida)
    private readonly corridasRepository: Repository<Corrida>,
    @InjectRepository(Motorista)
    private readonly motoristasRepository: Repository<Motorista>,
    @InjectRepository(Passageiro)
    private readonly passageirosRepository: Repository<Passageiro>,
    @InjectRepository(Veiculo)
    private readonly veiculosRepository: Repository<Veiculo>,
    @InjectRepository(ServiceCategory)
    private readonly serviceCategoriesRepository: Repository<ServiceCategory>,
    @InjectRepository(CustomService)
    private readonly customServicesRepository: Repository<CustomService>,
    @InjectRepository(CorridaMensagem)
    private readonly corridaMensagensRepository: Repository<CorridaMensagem>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Rating)
    private readonly ratingsRepository: Repository<Rating>,
    @InjectRepository(SecurityRiskArea)
    private readonly riskAreaRepository: Repository<SecurityRiskArea>,
    @InjectRepository(SettlementOutbox)
    private readonly settlementOutboxRepository: Repository<SettlementOutbox>,
    @InjectRepository(IdempotencyKey)
    private readonly idempotencyKeysRepository: Repository<IdempotencyKey>,
    private readonly auditLogsService: AuditLogsService,
    private readonly emailService: EmailService,
    private readonly pricingRulesService: PricingRulesService,
    private readonly pricingEngine: CategoryPricingEngine,
    private readonly billingPlansService: BillingPlansService,
    private readonly tenantsService: TenantsService,
    private readonly dispatchService: DispatchService,
    private readonly dynamicFaresService: DynamicFaresService,
    private readonly notificationsService: NotificationsService,
    private readonly trackingService: TrackingService,
    private readonly eventsGateway: EventsGateway,
    private readonly rideEventsService: RideEventsService,
    private readonly walletsService: WalletsService,
    private readonly operationalRulesService: OperationalRulesService,
    private readonly settingsService: SettingsService,
    private readonly motoristasService: MotoristasService,
    private readonly paymentsService: PaymentsService,
    private readonly marketingService: MarketingService,
    private readonly cuponsService: CuponsService,
    private readonly geofenceRulesService: GeofenceRulesService,
    @InjectQueue(DISPATCH_FOLLOWUP_QUEUE) private readonly dispatchFollowUpQueue: Queue,
    private readonly metricsService: MetricsService,
    private readonly storageService: StorageService,
    // RN-036 — opcional só para os testes que montam o service sem ele; no app
    // o TenantsModule é global e sempre o fornece.
    @Optional() private readonly tenantReadiness?: TenantReadinessService,
    // RN-041/RN-042 (Etapa 3) — opcionais pelo mesmo motivo; o CorridasModule
    // sempre fornece os dois. Sem RotaEstimativaService a estimativa usa o
    // fallback documentado (estimativaLinhaReta).
    @Optional() private readonly cotacoes?: CotacaoService,
    @Optional() private readonly rotaEstimativa?: RotaEstimativaService,
    // RN-045 — opcional pelo mesmo motivo (testes antigos montam sem ele).
    @Optional() private readonly metodosCorrida?: MetodosCorridaService,
    // P1-08 — idem: recibo por e-mail ao passageiro no fechamento.
    @Optional() private readonly reciboCorridaService?: ReciboCorridaService,
    // RN-061 — proxy de voz (Noop até B-04); opcional pelos testes antigos.
    @Optional() @Inject(VOICE_PROXY_PROVIDER) private readonly voiceProxy?: VoiceProxyProvider,
    // Progressão de motoristas — desconto de comissão do nível (opcional pelos testes antigos).
    @Optional() private readonly progressao?: ProgressaoService,
  ) {}

  // Estados 02 e 05 — lê CORRIDAS_CONFIG do tenant de uma vez só (mesma
  // configuração de Painel Master > Corridas > Configurações) e devolve os
  // dois valores usados no RideAcceptedDto: tempo de espera gratuito (Estado
  // 05, WaitingPassengerCard) e tempo visível do card de corrida aceita
  // (Estado 02, RideAcceptedContainer no mobile, antes fixo em
  // CARD_VISIBLE_MS=6000). Sem configuração salva (tenant nunca abriu a
  // tela, ou chave ausente), cai nos padrões de produto — nunca undefined
  // pro app.
  private async getConfiguracoesCorridas(tenantId: string): Promise<{
    tempoEsperaGratuitoMinutos: number; tempoCardAceitoSegundos: number; pedagioMaximoPorCorrida: number; limiteDividaMotorista: number;
  }> {
    const settings = await this.settingsService.findAll(tenantId);
    const raw = settings[CORRIDAS_CONFIG_SETTINGS_KEY];
    let parsed: { tempoMaximoEsperaMinutos?: number; tempoCardAceitoSegundos?: number; pedagioMaximoPorCorrida?: number; limiteDividaMotorista?: number } = {};
    if (raw) {
      try {
        parsed = JSON.parse(raw) as typeof parsed;
      } catch {
        parsed = {};
      }
    }
    const minutos = Number(parsed.tempoMaximoEsperaMinutos);
    const segundos = Number(parsed.tempoCardAceitoSegundos);
    // F6-02 — teto do pedágio declarado pelo motorista (preço da franquia).
    const tetoPedagio = Number(parsed.pedagioMaximoPorCorrida);
    return {
      tempoEsperaGratuitoMinutos: Number.isFinite(minutos) && minutos > 0 ? minutos : TEMPO_ESPERA_GRATUITO_PADRAO_MIN,
      tempoCardAceitoSegundos: Number.isFinite(segundos) && segundos > 0 ? segundos : TEMPO_CARD_ACEITO_PADRAO_SEG,
      pedagioMaximoPorCorrida: Number.isFinite(tetoPedagio) && tetoPedagio >= 0 && parsed.pedagioMaximoPorCorrida != null ? tetoPedagio : PEDAGIO_MAXIMO_PADRAO,
      // RN-064 — dívida máxima do motorista (comissões de corridas em dinheiro).
      limiteDividaMotorista: Number.isFinite(Number(parsed.limiteDividaMotorista)) && Number(parsed.limiteDividaMotorista) >= 0 && parsed.limiteDividaMotorista != null
        ? Number(parsed.limiteDividaMotorista) : LIMITE_DIVIDA_MOTORISTA_PADRAO,
    };
  }

  // requester opcional: chamado internamente (create/aceitar/iniciar/finalizar/
  // cancelar/update) sem requester, pra devolver o estado fresco do registro
  // que a própria operação acabou de tocar — a checagem de acesso já foi
  // feita (ou não se aplica) nesses pontos. O controller SEMPRE passa
  // requester nas rotas GET públicas.
  async findAll(
    requester?: RequestingUser & { sub?: string },
    tenantIdParam?: string,
    passageiroId?: string,
    motoristaId?: string,
    status?: CorridaStatus,
    page: number | string = 1,
    limit: number | string = DEFAULT_PAGE_LIMIT,
    // Período pela data da solicitação (created_at) — já validado no controller.
    periodo?: { desde?: Date; ate?: Date },
    listagem?: ListagemCorridasFiltros,
  ) {
    page = safePage(page);
    limit = safePageLimit(limit);
    const tenantId = requester ? scopedTenantId(requester, tenantIdParam) : tenantIdParam;

    // 3ª passada (red-team): fail-CLOSED. Um requester que NÃO é papel Matriz e
    // NÃO tem tenantId (papel de franquia mal-provisionado, ou um papel legado
    // do enum do banco fora do enum TypeScript — ver drift users_role_enum)
    // caía no fallback `?? undefined` e recebia a REDE INTEIRA de corridas.
    // Agora: sem tenant resolvido e sem ser Matriz → não vê nada.
    if (requester && !ADMIN_ROLES.includes(requester.role) && !tenantId) {
      return { data: [], meta: { total: 0, page, limit, totalPages: 0 } };
    }

    const query = this.corridasRepository.createQueryBuilder('c');

    // P7 hardening: achado real ao auditar o backend pra ligar o Histórico do
    // Passageiro — GET /corridas não tem @Roles (mesmo motivo do DRIVER
    // acima, é a listagem administrativa geral), então um PASSENGER
    // autenticado conseguia ler o histórico de QUALQUER outro passageiro do
    // mesmo tenant só passando o passageiroId de outra pessoa na query.
    // Mesmo princípio de nunca confiar em identidade vinda do cliente já
    // aplicado ao DRIVER logo acima nesta função.
    if (requester?.role === Role.PASSENGER && requester.sub) {
      const passageiro = await this.passageirosRepository.findOne({ where: { userId: requester.sub } });
      // Gate adversarial Central Operacional Live (F-02): o sentinela
      // '__nenhum__' não é um UUID válido — a coluna `passageiro_id` é uuid,
      // então filtrar por esse valor nunca "não encontra nada", derruba a
      // query inteira com QueryFailedError (500). Cenário real: usuário com
      // role PASSENGER provisionado antes do registro `passageiros` existir.
      // Curto-circuita igual ao caso "sem tenant" 2 blocos abaixo — fail
      // closed sem tocar o banco com um valor que o tipo da coluna rejeita.
      if (!passageiro) return { data: [], meta: { total: 0, page, limit, totalPages: 0 } };
      passageiroId = passageiro.id;
    }

    if (tenantId) query.andWhere('c.tenant_id = :tenantId', { tenantId });
    if (passageiroId) query.andWhere('c.passageiro_id = :passageiroId', { passageiroId });
    if (motoristaId) query.andWhere('c.motorista_id = :motoristaId', { motoristaId });
    if (status) query.andWhere('c.status = :status', { status });
    if (periodo?.desde) query.andWhere('c.created_at >= :desde', { desde: periodo.desde });
    if (periodo?.ate) query.andWhere('c.created_at <= :ate', { ate: periodo.ate });
    if (listagem?.categoriaId) query.andWhere('c.categoria_id = :categoriaId', { categoriaId: listagem.categoriaId });
    if (listagem?.endereco?.trim()) {
      const end = likeLiteral(listagem.endereco);
      query.andWhere(new Brackets((qb) => {
        qb.where('c.origem_endereco ILIKE :end', { end }).orWhere('c.destino_endereco ILIKE :end', { end });
      }));
    }
    if (listagem?.busca?.trim()) {
      const termo = likeLiteral(listagem.busca);
      // Código = os 8 primeiros caracteres do id mostrados na tela (prefixo).
      // Só entra quando o texto PARECE um código (hex, ≥4) — senão "ana"
      // casaria com todo id começando por "a".
      const bruto = listagem.busca.trim().toLowerCase();
      const codigo = /^[0-9a-f-]{4,36}$/.test(bruto) ? `${bruto}%` : null;
      // Subconsultas no MESMO tenant da corrida: o nome nunca casa com pessoa
      // de outra franquia (defesa em profundidade além do filtro de tenant acima).
      query.andWhere(new Brackets((qb) => {
        qb.where('c.passageiro_id IN (SELECT p.id FROM passageiros p WHERE p.tenant_id = c.tenant_id AND p.name ILIKE :termo)', { termo })
          .orWhere('c.motorista_id IN (SELECT m.id FROM motoristas m WHERE m.tenant_id = c.tenant_id AND m.name ILIKE :termo)', { termo });
        if (codigo) qb.orWhere('CAST(c.id AS TEXT) LIKE :codigo', { codigo });
      }));
    }

    // Resumo do período (histórico de um motorista no painel): agregado no banco
    // sobre o MESMO filtro, não só a página exibida.
    const resumoQuery = motoristaId ? query.clone() : null;

    const total = await query.getCount();
    const pagina = await query
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('c.created_at', 'DESC')
      .getMany();
    const data = listagem ? await this.comNomesDaListagem(pagina) : pagina;

    if (!resumoQuery) return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
    const r = await resumoQuery
      .select(`COUNT(*) FILTER (WHERE c.status = '${CorridaStatus.FINALIZADA}')`, 'finalizadas')
      .addSelect(`COUNT(*) FILTER (WHERE c.status = '${CorridaStatus.CANCELADA}')`, 'canceladas')
      .addSelect(`COALESCE(SUM(c.valor_motorista) FILTER (WHERE c.status = '${CorridaStatus.FINALIZADA}'), 0)`, 'ganhos')
      .addSelect(`COALESCE(SUM(c.distancia_km) FILTER (WHERE c.status = '${CorridaStatus.FINALIZADA}'), 0)`, 'km')
      .getRawOne<{ finalizadas: string; canceladas: string; ganhos: string; km: string }>();
    const resumo = {
      finalizadas: Number(r?.finalizadas ?? 0),
      canceladas: Number(r?.canceladas ?? 0),
      ganhos: Number(Number(r?.ganhos ?? 0).toFixed(2)),
      km: Number(Number(r?.km ?? 0).toFixed(1)),
    };
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) }, resumo };
  }

  // Nomes da página da listagem do painel — 3 consultas em lote (nunca N+1),
  // só sobre os ids da página. Pessoa/categoria de outro tenant não é
  // resolvida (mesma defesa de enrichComPassageiroECategoria).
  private async comNomesDaListagem(corridas: Corrida[]) {
    const ids = <K extends keyof Corrida>(k: K) => [...new Set(corridas.map((c) => c[k]).filter(Boolean))] as string[];
    const [passageiroIds, motoristaIds, categoriaIds] = [ids('passageiroId'), ids('motoristaId'), ids('categoriaId')];
    const [passageiros, motoristas, categorias] = await Promise.all([
      passageiroIds.length ? this.passageirosRepository.find({ where: { id: In(passageiroIds) }, select: { id: true, name: true, tenantId: true } }) : Promise.resolve([]),
      motoristaIds.length ? this.motoristasRepository.find({ where: { id: In(motoristaIds) }, select: { id: true, name: true, tenantId: true } }) : Promise.resolve([]),
      categoriaIds.length ? this.serviceCategoriesRepository.find({ where: { id: In(categoriaIds) }, select: { id: true, name: true, tenantId: true } }) : Promise.resolve([]),
    ]);
    const mapa = (rows: { id: string; name: string; tenantId?: string | null }[]) => new Map(rows.map((r) => [r.id, r]));
    const [pMap, mMap, cMap] = [mapa(passageiros), mapa(motoristas), mapa(categorias)];
    const nome = (m: Map<string, { name: string; tenantId?: string | null }>, id: string | null, tenantId: string, aceitaRede = false) => {
      const r = id ? m.get(id) : undefined;
      if (!r) return null;
      return r.tenantId === tenantId || (aceitaRede && !r.tenantId) ? r.name : null;
    };
    return corridas.map((c) => ({
      ...c,
      passageiroNome: nome(pMap, c.passageiroId, c.tenantId),
      motoristaNome: nome(mMap, c.motoristaId, c.tenantId),
      // Categoria pode ser modelo de rede (tenant nulo) — aceita.
      categoriaNome: nome(cMap, c.categoriaId, c.tenantId, true),
    }));
  }

  async findOne(id: string, requester?: RequestingUser): Promise<Corrida> {
    const corrida = await this.corridasRepository.findOne({ where: { id } });
    if (!corrida) throw new NotFoundException('Corrida não encontrada');
    if (requester) assertTenantAccess(corrida.tenantId, requester);
    return corrida;
  }

  // Menu do Motorista — Histórico/Detalhes. Corrida não tem relations do
  // TypeORM (nenhum @ManyToOne) — o Card de Oferta/Aceita já resolve
  // passageiro/categoria manualmente pro mesmo fim (ver getOfertaPendente/
  // getCorridaAceita); aqui é a versão enxuta pra lista/detalhe histórico,
  // sem recalcular financeiro (já persistido em valorTotal/valorMotorista) —
  // busca em lote pra não virar N+1 numa lista paginada.
  private async enrichComPassageiroECategoria(corridas: Corrida[]) {
    const passageiroIds = [...new Set(corridas.map((c) => c.passageiroId).filter(Boolean))];
    const categoriaIds = [...new Set(corridas.map((c) => c.categoriaId).filter(Boolean))] as string[];
    const servicoIds = [...new Set(corridas.flatMap((c) => c.serviceOptionIds ?? []))] as string[];

    const [passageiros, categorias, servicos] = await Promise.all([
      passageiroIds.length ? this.passageirosRepository.find({ where: { id: In(passageiroIds) } }) : Promise.resolve([]),
      categoriaIds.length ? this.serviceCategoriesRepository.find({ where: { id: In(categoriaIds) } }) : Promise.resolve([]),
      servicoIds.length ? this.customServicesRepository.find({ where: { id: In(servicoIds) } }) : Promise.resolve([]),
    ]);
    const passageiroMap = new Map(passageiros.map((p) => [p.id, p.name]));
    const categoriaMap = new Map(categorias.map((c) => [c.id, c.name]));
    // Só resolve serviço do MESMO tenant da corrida (defesa em profundidade além do
    // RLS — corridas antigas podem ter id de serviço de outra franquia gravado).
    const servicoMap = new Map(servicos.map((s) => [s.id, { nome: s.nome, icone: s.icone, tenantId: s.tenantId }]));

    return corridas.map((c) => ({
      ...c,
      passageiroNome: passageiroMap.get(c.passageiroId) ?? null,
      categoriaNome: c.categoriaId ? (categoriaMap.get(c.categoriaId) ?? null) : null,
      // `servicos` traz o ícone real do catálogo (Painel Master —
      // custom-services.icone) pro app renderizar via ServiceIcon, nunca um
      // placeholder (BR-HIST-004). `servicosNomes` mantido por compat.
      servicos: (c.serviceOptionIds ?? [])
        .map((sid) => {
          const s = servicoMap.get(sid);
          return s && s.tenantId === c.tenantId ? { id: sid, nome: s.nome, icone: s.icone } : null;
        })
        .filter((s): s is { id: string; nome: string; icone: string } => !!s),
      servicosNomes: (c.serviceOptionIds ?? []).map((sid) => servicoMap.get(sid)).filter((x) => x?.tenantId === c.tenantId).map((x) => x!.nome),
    }));
  }

  // Menu do Motorista — Histórico. GET /corridas/:id não tem @Roles (todo
  // usuário autenticado do tenant pode consultar), então pra um DRIVER só
  // dá acesso à PRÓPRIA corrida (senão qualquer motorista logado conseguiria
  // ler corrida de outro só sabendo o ID). Mesmo padrão de resolução +
  // checagem de dono já usado em avaliarComoMotorista()/recusarComoMotorista().
  async findOneComoMotorista(id: string, userId: string) {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
    const corrida = await this.findOne(id);
    if (corrida.motoristaId !== motorista.id) {
      throw new ForbiddenException('Esta corrida não pertence ao motorista autenticado');
    }
    const [enriquecida] = await this.enrichComPassageiroECategoria([corrida]);
    // P0-20 — o motorista digita o PIN, nunca o lê aqui (o interceptor do
    // controller também limpa; aqui fica a garantia no próprio service).
    return semSegredosDeEmbarque(enriquecida);
  }

  // Hardening P-06: GET /corridas/:id (e /:id/eventos) para um PASSENGER só
  // pode devolver a PRÓPRIA corrida — antes só havia checagem de tenant, então
  // um passageiro lia a corrida de qualquer outro passageiro da mesma franquia
  // (endereços, valores, motorista, linha do tempo) só sabendo o UUID. Mesmo
  // padrão de findOneComoMotorista / getCorridaComoPassageiro.
  async findOneComoPassageiro(id: string, userId: string) {
    const passageiro = await this.resolvePassageiroPeloUsuario(userId);
    const corrida = await this.findOne(id);
    if (corrida.passageiroId !== passageiro.id) {
      throw new ForbiddenException('Esta corrida não pertence ao passageiro autenticado');
    }
    const [enriquecida] = await this.enrichComPassageiroECategoria([corrida]);
    return enriquecida;
  }

  async assertCorridaVisivelPor(id: string, requester: RequestingUser & { sub?: string }): Promise<Corrida> {
    if (requester.role === Role.PASSENGER && requester.sub) {
      const passageiro = await this.resolvePassageiroPeloUsuario(requester.sub);
      const corrida = await this.findOne(id);
      if (corrida.passageiroId !== passageiro.id) throw new ForbiddenException('Esta corrida não pertence ao passageiro autenticado');
      return corrida;
    }
    if (requester.role === Role.DRIVER && requester.sub) {
      const motorista = await this.motoristasRepository.findOne({ where: { userId: requester.sub } });
      if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
      const corrida = await this.findOne(id);
      if (corrida.motoristaId !== motorista.id) throw new ForbiddenException('Esta corrida não pertence ao motorista autenticado');
      return corrida;
    }
    return this.findOne(id, requester); // admin/matriz — escopo de tenant
  }

  // Menu do Motorista — Histórico (GET /corridas/minhas e .../resumo-periodo,
  // busca inteligente + filtros avançados). `buildMinhasQuery` é a base
  // compartilhada pelas duas rotas — nunca confia em tenantId/motoristaId
  // vindo do cliente (resolvido sempre a partir do JWT), diferente de
  // GET /corridas?motoristaId=, que é só pra chamada administrativa.
  private periodRanges(now = new Date()): { hoje: Date; semana: Date; mes: Date } {
    const hoje = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diaSemanaISO = now.getDay() === 0 ? 7 : now.getDay(); // segunda=1 .. domingo=7
    const semana = new Date(hoje);
    semana.setDate(hoje.getDate() - (diaSemanaISO - 1));
    const mes = new Date(now.getFullYear(), now.getMonth(), 1);
    return { hoje, semana, mes };
  }

  private resolveDateRange(filtros: MinhasFiltros): { desde?: Date; ate?: Date } {
    if (filtros.dataInicial || filtros.dataFinal) {
      return {
        desde: filtros.dataInicial ? new Date(filtros.dataInicial) : undefined,
        ate: filtros.dataFinal ? new Date(filtros.dataFinal) : undefined,
      };
    }
    if (filtros.periodo) {
      const ranges = this.periodRanges();
      return { desde: ranges[filtros.periodo] };
    }
    return {};
  }

  // Busca (BR-HIST-006) cobre passageiro/endereço/data/código — código da
  // corrida é o próprio `id` (não existe campo dedicado no schema). Data é
  // coberta pelos filtros de período/intervalo, não pela busca textual.
  private buildMinhasQuery(motorista: Motorista, filtros: MinhasFiltros): SelectQueryBuilder<Corrida> {
    const query = this.corridasRepository.createQueryBuilder('c')
      .where('c.tenant_id = :tenantId', { tenantId: motorista.tenantId })
      .andWhere('c.motorista_id = :motoristaId', { motoristaId: motorista.id });

    if (filtros.status) query.andWhere('c.status = :status', { status: filtros.status });
    if (filtros.categoriaId) query.andWhere('c.categoria_id = :categoriaId', { categoriaId: filtros.categoriaId });

    const { desde, ate } = this.resolveDateRange(filtros);
    if (desde) query.andWhere('COALESCE(c.finalizado_at, c.cancelado_at, c.created_at) >= :desde', { desde });
    if (ate) query.andWhere('COALESCE(c.finalizado_at, c.cancelado_at, c.created_at) <= :ate', { ate });

    if (filtros.search?.trim()) {
      const termo = `%${filtros.search.trim()}%`;
      // Data fica de fora da busca textual (coberta pelos chips de período/
      // intervalo, que são o mecanismo real pra filtrar por data — um ILIKE
      // sobre timestamp exigiria supor um formato de digitação específico).
      query.andWhere(new Brackets((qb) => {
        qb.where('c.origem_endereco ILIKE :termo', { termo })
          .orWhere('c.destino_endereco ILIKE :termo', { termo })
          .orWhere('CAST(c.id AS TEXT) ILIKE :termo', { termo })
          .orWhere('c.passageiro_id IN (SELECT id FROM passageiros WHERE name ILIKE :termo)', { termo })
          .orWhere('c.categoria_id IN (SELECT id FROM service_categories WHERE name ILIKE :termo)', { termo });
      }));
    }

    return query;
  }

  // Usado por comparativoSemana() (Menu do Motorista — Ganhos, mais abaixo) —
  // não relacionado ao resumo do Histórico (getResumoFiltradoComoMotorista).
  private async somaPeriodo(motoristaId: string, desde: Date): Promise<{ corridas: number; ganho: number }> {
    const row = await this.corridasRepository.createQueryBuilder('c')
      .where('c.motorista_id = :motoristaId', { motoristaId })
      .andWhere('c.status = :status', { status: CorridaStatus.FINALIZADA })
      .andWhere('c.finalizado_at >= :desde', { desde })
      .select('COUNT(*)', 'corridas')
      .addSelect('COALESCE(SUM(c.valor_motorista), 0)', 'ganho')
      .getRawOne<{ corridas: string; ganho: string }>();
    return { corridas: Number(row?.corridas ?? 0), ganho: Number(row?.ganho ?? 0) };
  }

  private async resolveMotoristaPeloUsuario(userId: string): Promise<Motorista> {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
    return motorista;
  }

  // Hardening M-03/M-04/M-12: nas transições de corrida disparadas pelo app do
  // motorista (aceitar/iniciar/finalizar), a identidade vem SEMPRE do JWT — o
  // motorista da corrida tem que ser o motorista autenticado. Papéis Matriz
  // (MASTER/SUPER) agem em nome da operação e passam direto. Retorna o
  // Motorista resolvido (ou null pra Matriz) pra quem precisar.
  private async assertCorridaDoMotorista(
    corrida: Corrida, requester: RequestingUser & { sub?: string }, acao: string,
  ): Promise<Motorista | null> {
    if (MASTER_ROLES.includes(requester.role)) return null;
    if (!requester.sub) throw new ForbiddenException('Sessão inválida');
    const motorista = await this.resolveMotoristaPeloUsuario(requester.sub);
    if (corrida.motoristaId !== motorista.id) {
      throw new ForbiddenException(`Apenas o motorista atribuído pode ${acao} esta corrida`);
    }
    if (corrida.tenantId !== motorista.tenantId) {
      throw new ForbiddenException('Corrida de outra operação');
    }
    return motorista;
  }

  async findMinhas(userId: string, filtros: MinhasFiltros, page: number | string = 1, limit: number | string = DEFAULT_PAGE_LIMIT) {
    page = safePage(page);
    limit = safePageLimit(limit);
    const motorista = await this.resolveMotoristaPeloUsuario(userId);
    const query = this.buildMinhasQuery(motorista, filtros);
    const total = await query.getCount();
    const rows = await query
      .orderBy('c.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();
    const data = await this.enrichComPassageiroECategoria(rows);
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // Resumo financeiro do Histórico — agregação ao vivo sobre exatamente o
  // mesmo conjunto filtrado da lista (mesmos filtros de `findMinhas`), sem
  // tabela/snapshot novo (mesmo espírito de operational-dashboard).
  // `corridas` conta tudo que bate o filtro; `ganho`/`km` somam só
  // FINALIZADA (BR-HIST-003 — cancelada não tem valor final);
  // `tempoOnlineMinutos` vem de DriverOnlineSession (MotoristasService) e
  // ignora status/categoria/busca — é uma métrica de disponibilidade do
  // motorista no período, não por corrida.
  async getResumoFiltradoComoMotorista(userId: string, filtros: MinhasFiltros) {
    const motorista = await this.resolveMotoristaPeloUsuario(userId);
    const row = await this.buildMinhasQuery(motorista, filtros)
      .select('COUNT(*)', 'corridas')
      .addSelect('COALESCE(SUM(CASE WHEN c.status = :statusFinalizada THEN c.valor_motorista ELSE 0 END), 0)', 'ganho')
      .addSelect('COALESCE(SUM(CASE WHEN c.status = :statusFinalizada THEN c.distancia_km ELSE 0 END), 0)', 'km')
      .setParameter('statusFinalizada', CorridaStatus.FINALIZADA)
      .getRawOne<{ corridas: string; ganho: string; km: string }>();

    const { desde, ate } = this.resolveDateRange(filtros);
    const tempoOnlineMinutos = await this.motoristasService.somaTempoOnline(motorista.id, desde, ate);

    return {
      corridas: Number(row?.corridas ?? 0),
      ganho: Number(row?.ganho ?? 0),
      km: Number(row?.km ?? 0),
      tempoOnlineMinutos,
    };
  }

  // ─── Histórico do Passageiro ────────────────────────────────────────────
  // Espelha buildMinhasQuery/findMinhas/getResumoFiltradoComoMotorista acima,
  // só que escopado por passageiro em vez de motorista — mesmo endpoint
  // (GET /corridas/minhas), o controller bifurca por user.role. Nunca confia
  // em passageiroId vindo do cliente (resolvido do JWT), mesmo princípio já
  // documentado em resolveMotoristaPeloUsuario.
  private async resolvePassageiroPeloUsuario(userId: string): Promise<Passageiro> {
    const passageiro = await this.passageirosRepository.findOne({ where: { userId } });
    if (!passageiro) throw new ForbiddenException('Usuário autenticado não corresponde a um passageiro');
    return passageiro;
  }

  private buildMinhasQueryPassageiro(passageiro: Passageiro, filtros: MinhasFiltros): SelectQueryBuilder<Corrida> {
    const query = this.corridasRepository.createQueryBuilder('c')
      .where('c.tenant_id = :tenantId', { tenantId: passageiro.tenantId })
      .andWhere('c.passageiro_id = :passageiroId', { passageiroId: passageiro.id })
      // "Excluir do histórico" — soft-hide, nunca afeta financeiro/motorista/
      // auditoria (ver hiddenByPassengerAt na entidade). Filtro incondicional,
      // não é um chip de filtro escolhível: uma vez ocultada, some da lista.
      .andWhere('c.hidden_by_passenger_at IS NULL');

    if (filtros.status) query.andWhere('c.status = :status', { status: filtros.status });
    if (filtros.categoriaId) query.andWhere('c.categoria_id = :categoriaId', { categoriaId: filtros.categoriaId });

    const { desde, ate } = this.resolveDateRange(filtros);
    if (desde) query.andWhere('COALESCE(c.finalizado_at, c.cancelado_at, c.created_at) >= :desde', { desde });
    if (ate) query.andWhere('COALESCE(c.finalizado_at, c.cancelado_at, c.created_at) <= :ate', { ate });

    if (filtros.search?.trim()) {
      const termo = `%${filtros.search.trim()}%`;
      query.andWhere(new Brackets((qb) => {
        qb.where('c.origem_endereco ILIKE :termo', { termo })
          .orWhere('c.destino_endereco ILIKE :termo', { termo })
          .orWhere('CAST(c.id AS TEXT) ILIKE :termo', { termo })
          .orWhere('c.motorista_id IN (SELECT id FROM motoristas WHERE name ILIKE :termo)', { termo })
          .orWhere('c.categoria_id IN (SELECT id FROM service_categories WHERE name ILIKE :termo)', { termo });
      }));
    }

    return query;
  }

  // Zero round-trip extra pra abrir o Detalhe da Corrida a partir da lista —
  // já vem com motoristaNome/categoriaNome/servicos (mesma técnica de
  // enrichComPassageiroECategoria) e `avaliadoPeloPassageiro` (lookup em lote
  // na tabela ratings, pra Tela de Detalhe saber se deve mostrar "Avaliar
  // viagem" sem precisar de uma chamada por item da lista).
  private async enrichComMotoristaECategoria(corridas: Corrida[], passageiroUserId: string) {
    const motoristaIds = [...new Set(corridas.map((c) => c.motoristaId).filter(Boolean))] as string[];
    const categoriaIds = [...new Set(corridas.map((c) => c.categoriaId).filter(Boolean))] as string[];
    const servicoIds = [...new Set(corridas.flatMap((c) => c.serviceOptionIds ?? []))] as string[];
    const rideIds = corridas.map((c) => c.id);

    const [motoristas, categorias, servicos, avaliacoes] = await Promise.all([
      motoristaIds.length ? this.motoristasRepository.find({ where: { id: In(motoristaIds) } }) : Promise.resolve([]),
      categoriaIds.length ? this.serviceCategoriesRepository.find({ where: { id: In(categoriaIds) } }) : Promise.resolve([]),
      servicoIds.length ? this.customServicesRepository.find({ where: { id: In(servicoIds) } }) : Promise.resolve([]),
      rideIds.length
        ? this.ratingsRepository.find({ where: { rideId: In(rideIds), fromUserId: passageiroUserId, target: RatingTarget.DRIVER } })
        : Promise.resolve([]),
    ]);
    const motoristaMap = new Map(motoristas.map((m) => [m.id, m.name]));
    const categoriaMap = new Map(categorias.map((c) => [c.id, c.name]));
    // Só resolve serviço do MESMO tenant da corrida (defesa em profundidade além do
    // RLS — corridas antigas podem ter id de serviço de outra franquia gravado).
    const servicoMap = new Map(servicos.map((s) => [s.id, { nome: s.nome, icone: s.icone, tenantId: s.tenantId }]));
    const avaliadaSet = new Set(avaliacoes.map((a) => a.rideId));

    return corridas.map((c) => ({
      ...c,
      motoristaNome: c.motoristaId ? (motoristaMap.get(c.motoristaId) ?? null) : null,
      categoriaNome: c.categoriaId ? (categoriaMap.get(c.categoriaId) ?? null) : null,
      servicos: (c.serviceOptionIds ?? [])
        .map((sid) => {
          const s = servicoMap.get(sid);
          return s && s.tenantId === c.tenantId ? { id: sid, nome: s.nome, icone: s.icone } : null;
        })
        .filter((s): s is { id: string; nome: string; icone: string } => !!s),
      avaliadoPeloPassageiro: avaliadaSet.has(c.id),
    }));
  }

  async findMinhasComoPassageiro(userId: string, filtros: MinhasFiltros, page: number | string = 1, limit: number | string = DEFAULT_PAGE_LIMIT) {
    page = safePage(page);
    limit = safePageLimit(limit);
    const passageiro = await this.resolvePassageiroPeloUsuario(userId);
    const query = this.buildMinhasQueryPassageiro(passageiro, filtros);
    const total = await query.getCount();
    const rows = await query
      .orderBy('c.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();
    const data = await this.enrichComMotoristaECategoria(rows, userId);
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // Resumo do Histórico do Passageiro — Viagens realizadas/Valor total
  // gasto/Distância percorrida (mesmos filtros de findMinhasComoPassageiro).
  // Soma valor_total (o que o passageiro pagou), nunca valor_motorista (o
  // que o motorista recebeu) — são naturezas diferentes de um mesmo registro.
  async getResumoFiltradoComoPassageiro(userId: string, filtros: MinhasFiltros) {
    const passageiro = await this.resolvePassageiroPeloUsuario(userId);
    const row = await this.buildMinhasQueryPassageiro(passageiro, filtros)
      .select('COUNT(*)', 'corridas')
      .addSelect('COALESCE(SUM(CASE WHEN c.status = :statusFinalizada THEN c.valor_total ELSE 0 END), 0)', 'valorGasto')
      .addSelect('COALESCE(SUM(CASE WHEN c.status = :statusFinalizada THEN c.distancia_km ELSE 0 END), 0)', 'km')
      .setParameter('statusFinalizada', CorridaStatus.FINALIZADA)
      .getRawOne<{ corridas: string; valorGasto: string; km: string }>();

    return {
      corridas: Number(row?.corridas ?? 0),
      valorGasto: Number(row?.valorGasto ?? 0),
      km: Number(row?.km ?? 0),
    };
  }

  // "Excluir do histórico" (Histórico do Passageiro) — soft-hide, nunca
  // DELETE real. Confere posse (nunca confia em id vindo do cliente sem
  // checar), mesmo padrão de avaliarComoMotorista/getCorridaComoPassageiro.
  async ocultarComoPassageiro(userId: string, corridaId: string): Promise<void> {
    const passageiro = await this.resolvePassageiroPeloUsuario(userId);
    const corrida = await this.corridasRepository.findOne({ where: { id: corridaId } });
    if (!corrida) throw new NotFoundException('Corrida não encontrada');
    if (corrida.passageiroId !== passageiro.id) {
      throw new ForbiddenException('Esta corrida não pertence ao passageiro autenticado');
    }
    await this.corridasRepository.update(corridaId, { hiddenByPassengerAt: new Date() });
  }

  // ─── Menu do Motorista — Ganhos ─────────────────────────────────────────
  // Agregação ao vivo (sem tabela/snapshot novo, sem cron) sobre `corridas`
  // já finalizadas. Horas Online, Ganho por Hora e Taxa de Aceitação ficam
  // de fora por decisão de produto — não existe rastreamento de sessão
  // online/offline nem log de convocação/recusa por motorista hoje (recusar()
  // só remove o id de `motoristas_convocados`, sem deixar rastro), então não
  // há dado real pra essas 3 métricas ainda.
  private async somaPeriodoEntre(motoristaId: string, desde: Date, ate: Date): Promise<{ ganho: number }> {
    const row = await this.corridasRepository.createQueryBuilder('c')
      .where('c.motorista_id = :motoristaId', { motoristaId })
      .andWhere('c.status = :status', { status: CorridaStatus.FINALIZADA })
      .andWhere('c.finalizado_at >= :desde AND c.finalizado_at < :ate', { desde, ate })
      .select('COALESCE(SUM(c.valor_motorista), 0)', 'ganho')
      .getRawOne<{ ganho: string }>();
    return { ganho: Number(row?.ganho ?? 0) };
  }

  // `ate` (opcional): fim do período personalizado; sem ele, o período vai até agora.
  private async resumoGanhosPeriodo(motoristaId: string, desde: Date, ate?: Date): Promise<{ corridas: number; ganho: number; km: number }> {
    const q = this.corridasRepository.createQueryBuilder('c')
      .where('c.motorista_id = :motoristaId', { motoristaId })
      .andWhere('c.status = :status', { status: CorridaStatus.FINALIZADA })
      .andWhere('c.finalizado_at >= :desde', { desde });
    if (ate) q.andWhere('c.finalizado_at <= :ate', { ate });
    const row = await q
      .select('COUNT(*)', 'corridas')
      .addSelect('COALESCE(SUM(c.valor_motorista), 0)', 'ganho')
      .addSelect('COALESCE(SUM(c.distancia_km), 0)', 'km')
      .getRawOne<{ corridas: string; ganho: string; km: string }>();
    return { corridas: Number(row?.corridas ?? 0), ganho: Number(row?.ganho ?? 0), km: Number(row?.km ?? 0) };
  }

  private async ganhoPorCategoria(motoristaId: string, desde: Date, ate?: Date) {
    const q = this.corridasRepository.createQueryBuilder('c')
      .where('c.motorista_id = :motoristaId', { motoristaId })
      .andWhere('c.status = :status', { status: CorridaStatus.FINALIZADA })
      .andWhere('c.finalizado_at >= :desde', { desde });
    if (ate) q.andWhere('c.finalizado_at <= :ate', { ate });
    const rows: { categoriaId: string; total: string; corridas: string }[] = await q
      .andWhere('c.categoria_id IS NOT NULL')
      .select('c.categoria_id', 'categoriaId')
      .addSelect('COALESCE(SUM(c.valor_motorista), 0)', 'total')
      .addSelect('COUNT(*)', 'corridas')
      .groupBy('c.categoria_id')
      .getRawMany();
    if (rows.length === 0) return [];

    const categorias = await this.serviceCategoriesRepository.find({ where: { id: In(rows.map((r) => r.categoriaId)) } });
    const nomeMap = new Map(categorias.map((c) => [c.id, c.name]));
    const totalGeral = rows.reduce((acc, r) => acc + Number(r.total), 0) || 1;
    return rows
      .map((r) => ({
        categoriaId: r.categoriaId, nome: nomeMap.get(r.categoriaId) ?? 'Outra',
        total: Number(r.total), corridas: Number(r.corridas),
        pct: +((Number(r.total) / totalGeral) * 100).toFixed(1),
      }))
      .sort((a, b) => b.total - a.total);
  }

  // Um serviço personalizado não tem preço próprio dentro da corrida (só
  // `valorTotal` agregado) — quando uma corrida combina mais de um serviço, o
  // valor aparece integralmente em cada um (overlap real, não erro); é "ganho
  // de corridas que incluíram X", não uma divisão exata por serviço.
  private async ganhoPorServico(motoristaId: string, desde: Date, ate?: Date) {
    const rows: { servico_id: string; total: string; corridas: string }[] = await this.corridasRepository.manager.query(
      `SELECT elem AS servico_id, COALESCE(SUM(c.valor_motorista),0) AS total, COUNT(*) AS corridas
       FROM corridas c, LATERAL jsonb_array_elements_text(c.service_option_ids) AS elem
       WHERE c.motorista_id = $1 AND c.status = 'FINALIZADA' AND c.finalizado_at >= $2
         AND ($3::timestamptz IS NULL OR c.finalizado_at <= $3)
         AND c.service_option_ids IS NOT NULL AND jsonb_array_length(c.service_option_ids) > 0
       GROUP BY elem`,
      [motoristaId, desde, ate ?? null],
    );
    if (rows.length === 0) return [];

    const servicos = await this.customServicesRepository.find({ where: { id: In(rows.map((r) => r.servico_id)) } });
    const nomeMap = new Map(servicos.map((s) => [s.id, s.nome]));
    return rows
      .map((r) => ({
        servicoId: r.servico_id, nome: nomeMap.get(r.servico_id) ?? 'Outro',
        total: Number(r.total), corridas: Number(r.corridas),
      }))
      .sort((a, b) => b.total - a.total);
  }

  private async serieGanhos(motoristaId: string, period: PeriodoGanhos, desde: Date, ate?: Date) {
    if (period === 'custom') {
      // Personalizado: um ponto por dia (até 62 dias) ou por mês, no fuso do servidor (mesmo das demais séries).
      const fim = ate ?? new Date();
      const porDia = fim.getTime() - desde.getTime() <= 62 * 86_400_000;
      const rows: { bucket: Date; total: string }[] = await this.corridasRepository.manager.query(
        `SELECT date_trunc($4, finalizado_at) AS bucket, COALESCE(SUM(valor_motorista),0) AS total
         FROM corridas WHERE motorista_id = $1 AND status = 'FINALIZADA' AND finalizado_at >= $2 AND finalizado_at <= $3
         GROUP BY bucket ORDER BY bucket`,
        [motoristaId, desde, fim, porDia ? 'day' : 'month'],
      );
      const chave = (d: Date) => (porDia ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : `${d.getFullYear()}-${d.getMonth()}`);
      const map = new Map(rows.map((r) => [chave(new Date(r.bucket)), Number(r.total)]));
      const dois = (n: number) => String(n).padStart(2, '0');
      const pontos: { label: string; value: number }[] = [];
      const cursor = porDia ? new Date(desde.getFullYear(), desde.getMonth(), desde.getDate()) : new Date(desde.getFullYear(), desde.getMonth(), 1);
      while (cursor <= fim && pontos.length < 400) {
        pontos.push({
          label: porDia ? `${dois(cursor.getDate())}/${dois(cursor.getMonth() + 1)}` : `${dois(cursor.getMonth() + 1)}/${cursor.getFullYear()}`,
          value: map.get(chave(cursor)) ?? 0,
        });
        if (porDia) cursor.setDate(cursor.getDate() + 1); else cursor.setMonth(cursor.getMonth() + 1);
      }
      return pontos;
    }
    if (period === 'today') {
      const rows: { bucket: string; total: string }[] = await this.corridasRepository.manager.query(
        `SELECT EXTRACT(HOUR FROM finalizado_at)::int AS bucket, COALESCE(SUM(valor_motorista),0) AS total
         FROM corridas WHERE motorista_id = $1 AND status = 'FINALIZADA' AND finalizado_at >= $2
         GROUP BY bucket`,
        [motoristaId, desde],
      );
      const map = new Map(rows.map((r) => [Number(r.bucket), Number(r.total)]));
      return Array.from({ length: 24 }, (_, h) => ({ label: `${h}h`, value: map.get(h) ?? 0 }));
    }
    if (period === 'week') {
      const rows: { bucket: string; total: string }[] = await this.corridasRepository.manager.query(
        `SELECT EXTRACT(ISODOW FROM finalizado_at)::int AS bucket, COALESCE(SUM(valor_motorista),0) AS total
         FROM corridas WHERE motorista_id = $1 AND status = 'FINALIZADA' AND finalizado_at >= $2
         GROUP BY bucket`,
        [motoristaId, desde],
      );
      const map = new Map(rows.map((r) => [Number(r.bucket), Number(r.total)]));
      const LABELS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']; // ISODOW: 1=segunda .. 7=domingo
      return LABELS.map((label, i) => ({ label, value: map.get(i + 1) ?? 0 }));
    }
    const rows: { bucket: string; total: string }[] = await this.corridasRepository.manager.query(
      `SELECT LEAST(FLOOR((EXTRACT(DAY FROM finalizado_at) - 1) / 7) + 1, 5)::int AS bucket, COALESCE(SUM(valor_motorista),0) AS total
       FROM corridas WHERE motorista_id = $1 AND status = 'FINALIZADA' AND finalizado_at >= $2
       GROUP BY bucket`,
      [motoristaId, desde],
    );
    const map = new Map(rows.map((r) => [Number(r.bucket), Number(r.total)]));
    return Array.from({ length: 5 }, (_, i) => ({ label: `Sem ${i + 1}`, value: map.get(i + 1) ?? 0 }));
  }

  // Taxa de Cancelamento real: corridas designadas ao motorista (aceito_at no
  // período) vs. quantas delas ele mesmo cancelou. Taxa de Aceitação NÃO
  // entra aqui — ver comentário no topo desta seção.
  private async taxaCancelamento(motoristaId: string, desde: Date, ate?: Date): Promise<number> {
    const aceitasQ = this.corridasRepository.createQueryBuilder('c')
      .where('c.motorista_id = :motoristaId', { motoristaId })
      .andWhere('c.aceito_at >= :desde', { desde });
    if (ate) aceitasQ.andWhere('c.aceito_at <= :ate', { ate });
    const canceladasQ = this.corridasRepository.createQueryBuilder('c')
      .where('c.motorista_id = :motoristaId', { motoristaId })
      .andWhere('c.status = :status', { status: CorridaStatus.CANCELADA })
      .andWhere('c.cancelado_at >= :desde', { desde });
    if (ate) canceladasQ.andWhere('c.cancelado_at <= :ate', { ate });
    const [aceitas, canceladas] = await Promise.all([aceitasQ.getCount(), canceladasQ.getCount()]);
    return aceitas > 0 ? +((canceladas / aceitas) * 100).toFixed(1) : 0;
  }

  private async comparativoSemana(motoristaId: string): Promise<{ atual: number; anterior: number }> {
    const { semana } = this.periodRanges();
    const semanaAnteriorInicio = new Date(semana);
    semanaAnteriorInicio.setDate(semana.getDate() - 7);
    const [atual, anterior] = await Promise.all([
      this.somaPeriodo(motoristaId, semana),
      this.somaPeriodoEntre(motoristaId, semanaAnteriorInicio, semana),
    ]);
    return { atual: atual.ganho, anterior: anterior.ganho };
  }

  // period 'custom' exige `intervalo` (validado no controller); os demais usam os períodos fixos.
  async getResumoGanhos(motoristaId: string, period: PeriodoGanhos = 'week', intervalo?: { desde?: Date; ate?: Date }) {
    const { hoje, semana, mes } = this.periodRanges();
    if (period === 'custom' && !intervalo?.desde) throw new BadRequestException('Período personalizado exige data inicial e final.');
    const desde = period === 'custom' ? intervalo!.desde! : period === 'today' ? hoje : period === 'month' ? mes : semana;
    const ate = period === 'custom' ? intervalo?.ate : undefined;

    const [resumo, porCategoria, porServico, series, taxaCancelamento, comparativoSemana] = await Promise.all([
      this.resumoGanhosPeriodo(motoristaId, desde, ate),
      this.ganhoPorCategoria(motoristaId, desde, ate),
      this.ganhoPorServico(motoristaId, desde, ate),
      this.serieGanhos(motoristaId, period, desde, ate),
      this.taxaCancelamento(motoristaId, desde, ate),
      this.comparativoSemana(motoristaId),
    ]);

    return {
      period,
      intervalo: { desde, ate: ate ?? null },
      total: resumo.ganho,
      corridas: resumo.corridas,
      ticketMedio: resumo.corridas > 0 ? +(resumo.ganho / resumo.corridas).toFixed(2) : 0,
      km: resumo.km,
      taxaCancelamento,
      porCategoria,
      porServico,
      comparativoSemana,
      series,
    };
  }

  async getResumoGanhosComoMotorista(userId: string, period?: 'today' | 'week' | 'month') {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
    return this.getResumoGanhos(motorista.id, period);
  }

  // RN-074 — "Meu desempenho" no app do motorista (DRIVER_PERFORMANCE).
  // Janela móvel de 30 dias. Fórmulas (as mesmas exibidas no app):
  //   taxa de aceitação    = aceitas ÷ (aceitas + recusadas)
  //   taxa de cancelamento = canceladas pelo motorista ÷ aceitas
  // aceitas = corridas atribuídas a ele (aceito_at na janela), qualquer
  // desfecho; recusadas = corridas em que ele recusou explicitamente a oferta
  // (`motoristas_recusaram`). Oferta que expirou sem resposta ou foi pega por
  // outro motorista (OFERTA_ABERTA) não conta — não há registro por motorista
  // que separe as duas. Sem nenhuma oferta respondida a taxa é null ("sem
  // dados"), nunca 0% nem 100%. A nota vem da fonte única (ratings → espelho
  // motoristas.rating, F7-05).
  async getDesempenhoComoMotorista(userId: string) {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
    const dias = 30;
    const desde = new Date(Date.now() - dias * 86_400_000);
    const [row] = await this.corridasRepository.manager.query(
      `SELECT
         COUNT(*) FILTER (WHERE c.motorista_id = $1 AND c.aceito_at >= $2)::int AS aceitas,
         COUNT(*) FILTER (WHERE c.motorista_id = $1 AND c.status = 'FINALIZADA' AND c.finalizado_at >= $2)::int AS finalizadas,
         COUNT(*) FILTER (WHERE c.motorista_id = $1 AND c.status = 'CANCELADA' AND c.cancelamento_motivo = 'MOTORISTA_CANCELOU' AND c.aceito_at >= $2)::int AS canceladas,
         COUNT(*) FILTER (WHERE COALESCE(c.motoristas_recusaram, '[]'::jsonb) ? $1::text AND (c.motorista_id IS DISTINCT FROM $1) AND c.created_at >= $2)::int AS recusadas
       FROM corridas c
      WHERE c.tenant_id = $3
        AND c.created_at >= $2 - interval '1 day'
        AND (c.motorista_id = $1 OR COALESCE(c.motoristas_recusaram, '[]'::jsonb) ? $1::text)`,
      [motorista.id, desde, motorista.tenantId],
    );
    const [avaliacoes] = await this.corridasRepository.manager.query(
      `SELECT COUNT(*)::int AS total FROM ratings WHERE to_user_id = $1 AND target = 'DRIVER'`,
      [userId],
    );
    const aceitas = Number(row?.aceitas ?? 0);
    const recusadas = Number(row?.recusadas ?? 0);
    const canceladas = Number(row?.canceladas ?? 0);
    const pct = (n: number, d: number) => (d > 0 ? +((n / d) * 100).toFixed(1) : null);
    return {
      periodoDias: dias,
      ofertasRespondidas: aceitas + recusadas,
      aceitas,
      recusadas,
      finalizadas: Number(row?.finalizadas ?? 0),
      canceladasPeloMotorista: canceladas,
      taxaAceitacao: pct(aceitas, aceitas + recusadas),
      taxaCancelamento: pct(canceladas, aceitas),
      notaMedia: motorista.rating != null && Number(avaliacoes?.total ?? 0) > 0 ? Number(motorista.rating) : null,
      totalAvaliacoes: Number(avaliacoes?.total ?? 0),
    };
  }

  async getResumoGanhosMotorista(motoristaId: string, requester: RequestingUser, period?: PeriodoGanhos, intervalo?: { desde?: Date; ate?: Date }) {
    const motorista = await this.motoristasRepository.findOne({ where: { id: motoristaId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado');
    assertTenantAccess(motorista.tenantId, requester);
    return this.getResumoGanhos(motoristaId, period, intervalo);
  }

  // GATE FINAL (Zero Ressalvas) — Segurança & Risco, ressalva 01. Até aqui
  // `SecurityRiskArea.acoes` (bloquearCorridas/exigirPin/exigirCodigoEmbarque/
  // avisarMotorista/avisarPassageiro) era persistida mas nunca lida por
  // nenhum fluxo real — a Área de Risco não produzia efeito operacional
  // algum. Avaliada UMA VEZ, no instante da criação, contra `origemLat/Lng`
  // (círculo raioMetros via haversine, mesma técnica de DispatchService); o
  // resultado fica congelado na própria corrida (colunas area_risco_id/
  // exige*/avisar*) — editar ou apagar a área depois nunca muda o contrato já
  // assumido com esta corrida específica. Quando mais de uma área cobre o
  // ponto, a política é a mais restritiva: qualquer área pedindo uma ação
  // ativa essa ação (OR), e QUALQUER área com bloquearCorridas bloqueia.
  private async resolveRiskAreaContext(tenantId: string, lat?: number | null, lng?: number | null): Promise<{
    areaId: string | null; bloqueado: boolean; nomeAreaBloqueio: string | null;
    exigePin: boolean; exigeCodigo: boolean; avisarMotorista: boolean; avisarPassageiro: boolean;
  }> {
    const vazio = { areaId: null, bloqueado: false, nomeAreaBloqueio: null, exigePin: false, exigeCodigo: false, avisarMotorista: false, avisarPassageiro: false };
    if (lat == null || lng == null) return vazio;

    const areas = await this.riskAreaRepository.find({ where: { tenantId, ativo: true } });
    const dentro = areas.filter((a) => haversineKm(lat, lng, Number(a.centroLat), Number(a.centroLng)) * 1000 <= a.raioMetros);
    if (dentro.length === 0) return vazio;

    const bloqueio = dentro.find((a) => a.acoes?.bloquearCorridas);
    const acoes = (chave: keyof RiskAreaActions) => dentro.some((a) => a.acoes?.[chave]);
    return {
      areaId: dentro[0].id,
      bloqueado: !!bloqueio,
      nomeAreaBloqueio: bloqueio?.nome ?? null,
      exigePin: acoes('exigirPin'),
      exigeCodigo: acoes('exigirCodigoEmbarque'),
      avisarMotorista: acoes('avisarMotorista'),
      avisarPassageiro: acoes('avisarPassageiro'),
    };
  }

  // P0-20 — CSPRNG (crypto.randomInt) em vez de Math.random: o PIN é segredo.
  private gerarPin(): string {
    return gerarPinEmbarque();
  }

  private gerarCodigoEmbarque(): string {
    return gerarCodigoEmbarqueSeguro();
  }

  // Fluxo Confirmação e Pagamento (antes de buscar motorista) — a corrida é
  // criada aqui, mas o Dispatch Engine só é acionado depois do pagamento
  // resolvido: Dinheiro/Carteira resolvem na hora (síncrono), Cartão cobra
  // na hora (síncrono, Asaas), Pix fica pendente até o webhook confirmar
  // (WebhooksService → iniciarDespachoSeAprovado). Pagamento recusado/saldo
  // insuficiente cancela a corrida recém-criada em vez de deixá-la solta,
  // nunca despachada, pra sempre.
  async create(
    dto: CreateCorridaDto,
    requester?: RequestingUser & { sub?: string },
    // RN-051 / T-04 — Idempotency-Key do app (POST /corridas).
    idempotencyKey?: string,
    // RN-078 — só para o disparo interno de agendamento do app: a cotação já
    // foi consumida no agendamento e a corrida herda o preço travado nele.
    interno?: { cotacaoId: string | null; valorCotado: number | null },
  ): Promise<Corrida> {
    // CAT-03 — nunca confiar em tenantId/passageiroId do corpo.
    //  • PASSENGER: cria só a PRÓPRIA corrida, no PRÓPRIO tenant (corpo ignorado).
    //  • TENANT_ADMIN/MANAGER (atendimento): trava no próprio tenant.
    //  • MASTER/SUPER: usa o corpo (dispatch de rede).
    //  • Sem requester: chamada interna (scheduler de agendadas) — mantém compat.
    let tenantId = dto.tenantId;
    let passageiroId = dto.passageiroId;
    if (requester) {
      if (requester.role === Role.PASSENGER) {
        const passageiro = await this.passageirosRepository.findOne({ where: { userId: requester.sub } });
        if (!passageiro) throw new ForbiddenException('Usuário autenticado não corresponde a um passageiro');
        passageiroId = passageiro.id;
        tenantId = passageiro.tenantId;
      } else if (!MASTER_ROLES.includes(requester.role)) {
        if (!requester.tenantId) throw new ForbiddenException('Usuário sem tenant não pode solicitar corridas');
        tenantId = requester.tenantId;
        const passageiro = await this.passageirosRepository.findOne({ where: { id: passageiroId } });
        if (!passageiro || passageiro.tenantId !== tenantId) {
          throw new BadRequestException('Passageiro informado não pertence a esta operação.');
        }
      } else {
        // 3ª passada (red-team): mesmo pra Matriz (dispatch de rede), o
        // passageiro do corpo precisa pertencer ao tenant do corpo — evita
        // criar corrida estruturalmente inconsistente (passageiro do tenant B
        // numa corrida do tenant A) que quebra o fechamento financeiro.
        const passageiro = await this.passageirosRepository.findOne({ where: { id: passageiroId } });
        if (!passageiro || passageiro.tenantId !== tenantId) {
          throw new BadRequestException('Passageiro informado não pertence ao tenant da corrida.');
        }
      }
    }

    // RN-036 / P1-13 — corrida solicitada por usuário só numa operação pronta
    // (status ATIVO, tarifa, meio de pagamento). Antes a criação imediata não
    // olhava nem tenant.status.
    if (requester && tenantId && this.tenantReadiness) {
      await this.tenantReadiness.assertPronto(tenantId, 'PASSAGEIRO');
    }

    // P0-14 — o teto de paradas vale também para quem chama create() por
    // dentro (Central de Atendimento, agendadas), sem passar pelo DTO HTTP.
    assertParadasDentroDoLimite(dto.paradas);
    // RN-051 / T-04 — retry do app com a mesma Idempotency-Key (rede caiu
    // depois do servidor gravar) devolve a MESMA corrida, sem cobrar de novo.
    if (idempotencyKey && requester?.sub) {
      const anterior = await this.idempotencyKeysRepository.findOne({
        where: { userId: requester.sub, escopo: IDEMPOTENCIA_CRIAR_CORRIDA, chave: idempotencyKey },
      });
      if (anterior?.recursoId) return this.findOne(anterior.recursoId);
    }

    if (requester && tenantId && dto.pagamentoMetodo) {
      const passageiroPagador = passageiroId ? await this.passageirosRepository.findOne({ where: { id: passageiroId } }) : null;
      // RN-045 — método liberado pela franquia (`enabledPaymentMethods`),
      // dinheiro só com "aceito pagar em dinheiro" e cartão/Pix só com regra de
      // roteamento ativa e gateway capaz (a mesma fonte do GET payment-config).
      if (this.metodosCorrida) {
        await this.metodosCorrida.assertMetodoDisponivel(tenantId, dto.pagamentoMetodo, passageiroPagador ?? undefined);
      }
      // CAP-11 / RN-079 — Pix pós-pago de corrida anterior ainda não pago
      // bloqueia nova solicitação até ser quitado (o app leva à tela do Pix).
      if (passageiroId) {
        const pendente = await this.paymentsService.pixPendenteDoPassageiro(passageiroId);
        if (pendente) {
          throw new ConflictException({
            code: 'PIX_PENDENTE',
            message: `Você tem um Pix de R$ ${Number(pendente.amount).toFixed(2).replace('.', ',')} de uma corrida anterior em aberto. Pague para solicitar outra corrida.`,
            corridaId: pendente.rideId,
          });
        }
        // RN-064 — corrida anterior em dinheiro que o passageiro não pagou
        // bloqueia nova solicitação até a franquia regularizar.
        const divida = await this.dividaDinheiroDoPassageiro(passageiroId);
        if (divida) {
          throw new ConflictException({
            code: 'DIVIDA_CORRIDA_DINHEIRO',
            message: `A corrida de R$ ${Number(divida.valorTotal).toFixed(2).replace('.', ',')} paga em dinheiro ficou em aberto. Regularize com a operação para solicitar outra corrida.`,
            corridaId: divida.id,
          });
        }
      }
    }

    // CAT-03 — a categoria precisa existir, pertencer ao tenant da corrida e
    // estar ativa (soft-deleted é automaticamente excluído pelo @DeleteDateColumn).
    let categoriaDaCorrida: ServiceCategory | null = null;
    if (dto.categoriaId) {
      categoriaDaCorrida = await this.serviceCategoriesRepository.findOne({
        where: { id: dto.categoriaId, tenantId, active: true },
      });
      if (!categoriaDaCorrida) {
        throw new BadRequestException(
          'Categoria de corrida inválida: não existe, não pertence a esta operação ou está inativa.',
        );
      }
    }

    // GATE FINAL (Zero Ressalvas) — Segurança & Risco, ressalva 01. Checado
    // ANTES de qualquer reserva de pagamento/transação — uma área de risco
    // com bloquearCorridas nunca pode chegar a reservar saldo/cobrar cartão
    // pra depois cancelar a corrida. `bloqueado` audita a tentativa (quem,
    // onde, qual área) mesmo sem persistir a corrida em si.
    const riscoContexto = await this.resolveRiskAreaContext(tenantId as string, dto.origemLat, dto.origemLng);
    if (riscoContexto.bloqueado) {
      void this.auditLogsService.log({
        tenantId, userId: requester?.sub, action: 'SECURITY_AREA_RISCO_CORRIDA_BLOQUEADA',
        resource: 'security', resourceId: riscoContexto.areaId ?? undefined,
        metadata: { passageiroId, origemLat: dto.origemLat, origemLng: dto.origemLng, area: riscoContexto.nomeAreaBloqueio },
      });
      throw new ConflictException(`Não é possível solicitar corridas nesta região no momento — área de risco ativa (${riscoContexto.nomeAreaBloqueio}).`);
    }

    // Gate Cercas Geográficas — Critério 6. As 4 regras operacionais da cerca
    // eram persistidas mas NUNCA lidas (mesmo padrão do achado de Área de Risco).
    // `permitirEmbarque=false` numa cerca ATIVA que casa a categoria bloqueia a
    // ORIGEM; `permitirDesembarque=false` bloqueia o DESTINO. `true` (default de
    // toda cerca existente) não tem efeito → zero regressão até o operador marcar
    // uma restrição de propósito. Checado ANTES de reservar pagamento.
    const origem = geoPonto(dto.origemLat, dto.origemLng);
    const destino = geoPonto(dto.destinoLat, dto.destinoLng);
    // RN-043 / P0-13 — mesma checagem de cobertura da estimativa (a cotação
    // já barrou; aqui cobre painel/atendimento/agendadas, que não cotam).
    await this.geofenceRulesService.assertCobertura(tenantId as string, origem);
    await this.geofenceRulesService.assertPermitido(tenantId as string, dto.categoriaId ?? null, origem, 'permitirEmbarque');
    await this.geofenceRulesService.assertPermitido(tenantId as string, dto.categoriaId ?? null, destino, 'permitirDesembarque');
    await this.assertDestinoDaCategoria(tenantId as string, categoriaDaCorrida, destino);

    // Cupom (fecha o ciclo funcional — auditoria de certificação 100%
    // produção): validado contra o TENANT/CATEGORIA da própria corrida,
    // nunca o do requester (Matriz pode criar em nome de outro tenant).
    // Rejeita de forma clara e imediata em vez de aceitar o código e
    // silenciosamente não aplicar nada — isso seria "manipulação pelo
    // cliente" na direção oposta: o app mostra "cupom aplicado" e a corrida
    // cobra o valor cheio. O desconto em si só é calculado e CONSUMIDO no
    // fechamento (finalizar()) — aqui é só elegibilidade; valorMinimoCorrida
    // é reconferido lá, quando o valor real da corrida já existe.
    let cupomId: string | null = null;
    if (dto.cupomCodigo) {
      const validacao = await this.cuponsService.validarParaCorrida({
        codigo: dto.cupomCodigo,
        tenantId,
        categoriaId: dto.categoriaId ?? null,
        passageiroId,
      });
      if (!validacao.valido || !validacao.cupom) {
        throw new BadRequestException(validacao.mensagem || 'Cupom inválido para esta corrida');
      }
      cupomId = validacao.cupom.id;
    }

    // RN-041 / P0-12 — cotação travada: o passageiro confirma o preço que viu.
    // Conferida aqui (dona, validade, pontos/categoria/serviços/cupom) e
    // consumida dentro da transação abaixo.
    const cotacao = this.cotacoes
      ? await this.cotacoes.resolverParaCriacao({
        quoteId: dto.quoteId, exigida: requester?.role === Role.PASSENGER,
        tenantId: tenantId as string, passageiroId: passageiroId ?? null, entrada: dto,
      })
      : null;

    // Missão Enterprise Gold (Serviços Personalizados, achado C2 — Regras
    // Operacionais) — solicitarObservacao/solicitarUpload deixam de ser só
    // um toggle salvo em JSONB sem efeito: quando algum serviço anexado
    // exige, a criação da corrida rejeita com 400 na ausência do campo.
    // Mesma filtragem por tenantId do achado A (Cross-Tenant) — um
    // serviceOptionId de outro tenant nunca chega a ser resolvido aqui, e
    // portanto nunca pode obrigar observação/upload numa corrida alheia.
    const servicosAnexadosIds = (dto.serviceOptionIds ?? []).filter((s): s is string => !!s);
    const servicosAnexados = servicosAnexadosIds.length
      ? await this.customServicesRepository.find({ where: { id: In(servicosAnexadosIds), tenantId } })
      : [];
    for (const s of servicosAnexados) {
      if (servicoExigeObservacao(s) && !dto.observacaoPassageiro?.trim()) {
        throw new BadRequestException(`O serviço "${s.nome}" exige uma observação do passageiro para ser solicitado.`);
      }
      if (servicoExigeUpload(s) && !(dto.anexos && dto.anexos.length > 0)) {
        throw new BadRequestException(`O serviço "${s.nome}" exige o envio de foto/comprovante para ser solicitado.`);
      }
    }
    const precisaConfirmacaoMotorista = servicosAnexados.some((s) => servicoExigeConfirmacaoMotorista(s));
    const precisaConfirmacaoPassageiro = servicosAnexados.some((s) => servicoExigeConfirmacaoPassageiro(s));
    // COMP-F2-02 — categoria com "Exigir Aprovação Manual" (painel) entra no
    // mesmo fluxo de aprovação operacional dos serviços: não é despachada até
    // a operação aprovar. Antes a flag era salva e nunca lida.
    const precisaAprovacaoOperacional = servicosAnexados.some((s) => servicoExigeAprovacaoOperacional(s))
      || !!categoriaDaCorrida?.requiresManualApproval;

    // Missão Enterprise Gold Final (achado M) — `dto.anexos` chega do app como
    // data: URL (foto tirada/selecionada na hora, mesmo padrão já usado em
    // complaints/lost-found), nunca uma URL pronta. Valida CONTEÚDO real
    // (magic-bytes + ClamAV, mesmo validador do achado crítico de Central de
    // Comunicação — nunca reintroduzir aquela classe de vulnerabilidade aqui)
    // e move pro StorageService ANTES de entrar na transação abaixo, pra não
    // segurar o lock pessimista do passageiro durante upload de rede. Um item
    // que já chega como http(s) (staff pré-anexando por fora do app) passa
    // direto, sem re-upload.
    let anexosResolvidos: string[] | undefined = dto.anexos;
    if (dto.anexos && dto.anexos.length > 0) {
      anexosResolvidos = await Promise.all(dto.anexos.map(async (anexo, i) => {
        if (!anexo.startsWith('data:')) return anexo;
        const validacao = await validateChatAttachment(anexo, `corrida-anexo-${i}.jpg`, CORRIDA_ANEXO_MAX_BYTES);
        if (!validacao.valid) throw new BadRequestException(validacao.reason ?? 'Anexo inválido.');
        const mimeType = /^data:([^;,]+)/.exec(anexo)?.[1] ?? 'application/octet-stream';
        const stored = await this.storageService.upload({
          dataUrl: anexo, fileName: `corrida-anexo-${i}`, mimeType, folder: 'corridas',
        });
        return stored.url;
      }));
    }

    // TD-M16: impede corridas concorrentes/duplicadas do mesmo passageiro.
    // Serializa requisições paralelas travando a linha do passageiro
    // (SELECT ... FOR UPDATE) antes de checar e inserir — sem depender de um
    // índice único parcial (nenhuma migration).
    let repetida = false;
    const saved = await this.corridasRepository.manager.transaction(async (manager) => {
      if (passageiroId) {
        await manager.getRepository(Passageiro).findOne({ where: { id: passageiroId }, lock: { mode: 'pessimistic_write' } });
        // T-04 — requisição concorrente com a mesma chave esperou o lock acima:
        // a primeira já gravou a corrida, esta devolve a mesma.
        if (idempotencyKey && requester?.sub) {
          const anterior = await manager.getRepository(IdempotencyKey).findOne({
            where: { userId: requester.sub, escopo: IDEMPOTENCIA_CRIAR_CORRIDA, chave: idempotencyKey },
          });
          if (anterior?.recursoId) {
            repetida = true;
            return manager.getRepository(Corrida).findOneOrFail({ where: { id: anterior.recursoId } });
          }
        }
        const jaAtiva = await manager.getRepository(Corrida).findOne({
          where: { passageiroId, status: In(STATUS_ATIVOS_PASSAGEIRO) },
          select: { id: true, status: true },
        });
        if (jaAtiva) {
          throw new ConflictException('Você já tem uma corrida em andamento. Finalize ou cancele antes de solicitar outra.');
        }
      }
      const corrida = manager.getRepository(Corrida).create({
        ...dto,
        // Achado da regressão HTTP da RLS Fase C (Lote 4): o corpo podia trazer
        // id de serviço personalizado de OUTRA franquia — a validação acima o
        // ignorava, mas ele era gravado e a listagem resolvia o nome dele
        // (SERVICO_SECRETO_T2 aparecia na lista do motorista). Grava só os
        // serviços que existem no tenant da corrida.
        serviceOptionIds: dto.serviceOptionIds ? servicosAnexados.map((s) => s.id) : dto.serviceOptionIds,
        anexos: anexosResolvidos ?? null,
        tenantId,
        passageiroId,
        cupomId,
        status: CorridaStatus.SOLICITADA,
        areaRiscoId: riscoContexto.areaId,
        exigePinEmbarque: riscoContexto.exigePin,
        pinEmbarque: riscoContexto.exigePin ? this.gerarPin() : null,
        exigeCodigoEmbarque: riscoContexto.exigeCodigo,
        codigoEmbarque: riscoContexto.exigeCodigo ? this.gerarCodigoEmbarque() : null,
        avisarMotorista: riscoContexto.avisarMotorista,
        avisarPassageiro: riscoContexto.avisarPassageiro,
        confirmacaoMotoristaPendente: precisaConfirmacaoMotorista,
        confirmacaoPassageiroPendente: precisaConfirmacaoPassageiro,
        aprovacaoOperacionalStatus: precisaAprovacaoOperacional ? 'PENDENTE' : 'NAO_REQUERIDA',
        cotacaoId: cotacao?.id ?? (requester ? null : interno?.cotacaoId ?? null),
        valorCotado: cotacao ? Number(cotacao.total) : (requester ? null : interno?.valorCotado ?? null),
      });
      const salva = await manager.getRepository(Corrida).save(corrida);
      if (cotacao && this.cotacoes) await this.cotacoes.consumir(manager, cotacao.id, salva.id);
      // T-04 — chave gravada na MESMA transação da corrida (o lock do
      // passageiro acima serializa requisições concorrentes com a mesma chave).
      if (idempotencyKey && requester?.sub) {
        await manager.getRepository(IdempotencyKey).save(manager.getRepository(IdempotencyKey).create({
          tenantId: salva.tenantId, userId: requester.sub, escopo: IDEMPOTENCIA_CRIAR_CORRIDA, chave: idempotencyKey, recursoId: salva.id,
        }));
      }
      return salva;
    });
    if (repetida) return this.findOne(saved.id);

    // GATE FINAL (Zero Ressalvas) — avisarPassageiro produz efeito real assim
    // que o titular do alerta (o passageiro) é conhecido — não espera o
    // motorista, que só é atribuído em aceitar(). Best-effort: uma falha de
    // notificação nunca derruba a criação da corrida (mesmo racional de
    // notifyPanicActorStatus em security.service.ts).
    if (riscoContexto.avisarPassageiro && saved.passageiroId) {
      try {
        const passageiro = await this.passageirosRepository.findOne({ where: { id: saved.passageiroId } });
        if (passageiro?.userId) {
          await this.notificationsService.create(
            passageiro.userId, saved.tenantId, 'Atenção — área de risco',
            'Sua corrida passa por uma região sinalizada como área de risco pela operação. Mantenha-se atento durante o trajeto.',
            undefined, saved.id, 'risk_area_alert', 'TechDriver Segurança',
          );
          await this.corridasRepository.update(saved.id, { alertaPassageiroEnviadoEm: new Date() });
        }
      } catch (err) {
        this.logger.warn(`Alerta de área de risco (passageiro) falhou na corrida ${saved.id}: ${(err as Error).message}`);
      }
    }

    try {
      switch (dto.pagamentoMetodo) {
        case PagamentoMetodo.CARTEIRA_DIGITAL: {
          const valor = await this.valorEstimadoParaCobranca(saved);
          // C-03 (hardening): usar SEMPRE a identidade resolvida/persistida da
          // corrida (saved.passageiroId), nunca dto.passageiroId — que é bruto
          // do cliente. Antes, um passageiro passava o passageiroId de outra
          // pessoa (inclusive de outro tenant) e bloqueava o saldo da carteira
          // da vítima, sem liberação no cancelamento (fundos presos). O
          // expectedTenantId reforça no WalletsService: a carteira precisa ser
          // do mesmo tenant da corrida.
          // COMP-F3-03 — carteira inexistente (404) ou de outra operação (403)
          // era engolida pelo catch abaixo e a corrida ficava parada em
          // SOLICITADA sem despacho: agora é recusa clara e a corrida é cancelada.
          await this.walletsService.bloquearSaldoInterno(saved.passageiroId, valor, `Reserva da corrida ${saved.id}`, saved.tenantId)
            .catch((err) => {
              if (err instanceof NotFoundException) throw new BadRequestException('Você ainda não tem carteira nesta cidade. Escolha outra forma de pagamento.');
              if (err instanceof ForbiddenException) throw new BadRequestException('Carteira indisponível para esta operação. Escolha outra forma de pagamento.');
              throw err;
            });
          await this.corridasRepository.update(saved.id, { pagamentoStatus: PagamentoStatus.APROVADO, carteiraReservaValor: valor });
          await this.iniciarDespacho(await this.findOne(saved.id));
          break;
        }
        case PagamentoMetodo.CARTAO_CREDITO:
        case PagamentoMetodo.CARTAO_DEBITO: {
          // D2 / CAP-04 — pré-autorização pelo roteador com o cartão escolhido
          // (F3-02; senão o principal). P0-04 / RN-047: recusa → RECUSADO e a
          // corrida espera nova tentativa/troca de método na MESMA corrida
          // (F3-13) até a janela de PAGAMENTO_RECUSADO_JANELA_MIN, quando é
          // cancelada; incerto → conciliação (sem despacho até confirmar).
          const valor = await this.valorEstimadoParaCobranca(saved);
          // EST-07 — estado explícito durante a pré-autorização: o painel e o
          // app enxergam "aguardando pagamento", e a busca (com o relógio da
          // janela) só começa quando o cartão aprova (iniciarDespacho parte
          // daqui). Cartão recusado cai no catch abaixo e cancela.
          await this.corridasRepository.update(
            { id: saved.id, status: CorridaStatus.SOLICITADA } as any,
            { status: CorridaStatus.AGUARDANDO_PAGAMENTO },
          );
          const method = dto.pagamentoMetodo === PagamentoMetodo.CARTAO_CREDITO ? GatewayPaymentMethod.CARTAO_CREDITO : GatewayPaymentMethod.CARTAO_DEBITO;
          const resultado = await this.paymentsService.cobrarCartaoCorrida({
            rideId: saved.id, tenantId: saved.tenantId, passengerId: saved.passageiroId, amount: valor, method, cartaoId: dto.cartaoId ?? null,
          });
          await this.aplicarResultadoCobranca(saved.id, resultado.situacao, resultado.motivo);
          break;
        }
        case PagamentoMetodo.PIX: {
          // D3 / P0-07 — Pix da corrida é PÓS-PAGO: nada é cobrado agora; a
          // cobrança nasce no fechamento pelo valor final validado no servidor
          // (PaymentsService.reconcileForFinalizedRide). Vai direto ao despacho.
          await this.iniciarDespacho(saved);
          break;
        }
        default:
          // DINHEIRO (ou sem método informado — legado/atribuição manual)
          await this.iniciarDespacho(saved);
      }
    } catch (err) {
      if (err instanceof BadRequestException) {
        await this.corridasRepository.update(saved.id, {
          status: CorridaStatus.CANCELADA,
          cancelamentoMotivo: CancelamentoMotivo.PROBLEMA_TECNICO,
          cancelamentoDescricao: (err as Error).message,
          canceladoAt: new Date(),
        });
        throw err;
      }
      this.logger.warn(`Falha ao processar pagamento/despacho da corrida ${saved.id}: ${(err as Error).message}`);
    }

    return this.findOne(saved.id);
  }

  // Valor usado pra cobrar/reservar na confirmação — sempre recalculado no
  // servidor com a mesma fórmula real da estimativa pré-corrida
  // (estimarCorrida/calcularTarifaPorDistancia), nunca um valor mandado pelo
  // cliente. Pode diferir do valor final (finalizar() usa distância real
  // reportada pelo motorista) — ver capturarReservaCarteira/gap documentado
  // pra cartão.
  private async valorEstimadoParaCobranca(corrida: Corrida): Promise<number> {
    // RN-041 — corrida nascida de cotação cobra o preço travado nela.
    if (corrida.valorCotado != null) return Number(corrida.valorCotado);
    if (corrida.origemLat == null || corrida.origemLng == null || corrida.destinoLat == null || corrida.destinoLng == null) {
      throw new BadRequestException('Origem e destino com coordenadas são obrigatórios pra processar o pagamento desta corrida.');
    }
    const estimativa = await this.estimarCorrida({
      tenantId: corrida.tenantId,
      origemLat: Number(corrida.origemLat), origemLng: Number(corrida.origemLng),
      destinoLat: Number(corrida.destinoLat), destinoLng: Number(corrida.destinoLng),
      paradas: (corrida.paradas ?? []).map((p) => ({ lat: p.lat, lng: p.lng })),
      categoriaId: corrida.categoriaId ?? undefined,
      serviceOptionIds: corrida.serviceOptionIds ?? undefined,
      // Cupom já validado na criação (create() rejeita código inválido antes
      // de chegar aqui) — reflete o desconto no valor efetivamente
      // cobrado/reservado (Carteira/Cartão/Pix), não só no fechamento.
      cupomCodigo: corrida.cupomCodigo ?? undefined,
      passageiroId: corrida.passageiroId,
    });
    return estimativa.total;
  }

  // Dispatch Engine (P3 — hardening): antes desta chamada, os 6 modelos de
  // despacho configuráveis (Mais Próximo/Rodízio/Motorista Específico/Leilão/
  // Prioridade/Híbrido) não tinham nenhum efeito real — toda corrida dependia
  // de atribuição manual pelo atendimento. Falha aqui não derruba a corrida
  // (ela continua existindo e disponível pra atribuição manual); é só o
  // motor de busca automática que não roda. Extraído de create() pra também
  // ser chamado depois da confirmação de pagamento assíncrona (Pix).
  private iniciarDespacho(corrida: Corrida, excluirMotoristas?: string[], redespacho = false): Promise<void> {
    // Achado no e2e da Etapa 9 com RLS real (2026-11-17): o despacho também é
    // disparado no request de um MOTORISTA (desistência → redespacho, RN-056).
    // No contexto de posse dele a política `rls_posse` de `motoristas`/
    // `veiculos` só mostra a PRÓPRIA linha, então o motor não via nenhum outro
    // motorista e a corrida ficava em BUSCANDO_MOTORISTA sem convocar ninguém,
    // sem erro. A busca é o servidor agindo pela franquia: roda no escopo do
    // tenant da corrida (nunca bypass), seja qual for o contexto de quem disparou.
    return executarComoTenant(corrida.tenantId, 'despacho', () => this.iniciarDespachoNoTenant(corrida, excluirMotoristas, redespacho));
  }

  private async iniciarDespachoNoTenant(corrida: Corrida, excluirMotoristas?: string[], redespacho = false): Promise<void> {
    // Missão Enterprise Gold (achado C2 — Regras Operacionais,
    // `exigirAprovacaoOperacional`) — nasce em PENDENTE quando algum serviço
    // anexado exige; o motor automático de despacho não roda até um
    // MANAGER/TENANT_ADMIN aprovar via `aprovarOperacional()`, que chama
    // esta mesma função de novo assim que a aprovação acontece. A corrida
    // continua existindo (disponível pra atribuição manual), só a busca
    // automática fica suspensa — mesmo racional de "falha aqui não derruba
    // a corrida" já documentado abaixo.
    if (corrida.aprovacaoOperacionalStatus === 'PENDENTE') return;
    try {
      const cfg = await this.dispatchService.resolveEffectiveDispatchConfig(corrida.tenantId, corrida.categoriaId ?? null);
      // P0-08 — o relógio da busca começa AQUI (aprovação do pagamento ou da
      // operação), não em created_at: a corrida entra em BUSCANDO_MOTORISTA
      // mesmo sem nenhum convocado nesta primeira onda (a busca está rodando;
      // as ondas seguintes e o repasse cuidam do resto). UPDATE condicional:
      // corrida cancelada enquanto esperava o pagamento nunca é ressuscitada.
      // RN-056 — no redespacho a corrida já voltou a BUSCANDO_MOTORISTA (sem
      // motorista): o claim é sobre esse estado e o relógio recomeça.
      const claim = await this.corridasRepository.update(
        (redespacho
          ? { id: corrida.id, status: CorridaStatus.BUSCANDO_MOTORISTA, motoristaId: IsNull() }
          : { id: corrida.id, status: In(STATUS_PRE_DESPACHO) }) as any,
        {
          status: CorridaStatus.BUSCANDO_MOTORISTA, despachoIniciadoAt: () => 'now()',
          raioAtualKm: cfg.raioInicialKm, dispatchWave: 0,
          motoristasConvocados: [], ofertasEnviadasEm: {}, motoristasExpiraram: [],
        },
      );
      if (!claim.affected) return;

      const [ocupados, corridasHoje] = await Promise.all([
        this.motoristasOcupados(corrida.tenantId),
        this.corridasHojePorMotorista(corrida.tenantId),
      ]);
      const { metodo, convocados } = await this.dispatchService.resolve({
        tenantId: corrida.tenantId,
        origemLat: corrida.origemLat,
        origemLng: corrida.origemLng,
        categoriaId: corrida.categoriaId,
        serviceOptionIds: corrida.serviceOptionIds,
        ocupados,
        // RN-056 — no redespacho, quem desistiu (e quem já recusou) fica fora.
        excluirIds: excluirMotoristas?.length ? new Set(excluirMotoristas) : undefined,
        corridasHojePorMotorista: corridasHoje,
        raioAtualKm: cfg.raioInicialKm,
      });
      const agora = await this.agoraEpochDb();
      await this.corridasRepository.update({ id: corrida.id, status: CorridaStatus.BUSCANDO_MOTORISTA } as any, {
        metodoDespacho: metodo,
        motoristasConvocados: convocados,
        ofertasEnviadasEm: Object.fromEntries(convocados.map((id) => [id, agora])),
      });
      await this.notificarMotoristasConvocados(corrida.id, corrida.tenantId, convocados);

      // Gate Enterprise — dispara a cadeia de acompanhamento (expansão
      // progressiva de raio, vencimento de cada oferta com repasse ao
      // próximo e cancelamento automático ao fim da janela). Um job só (não
      // um setTimeout in-process) sobrevive a restart/deploy do backend.
      await this.agendarDispatchFollowUp(corrida.id, this.proximoTickDespachoSeg(cfg, 0, 0, convocados.length > 0 ? [cfg.tempoAceiteSeg] : []));
    } catch (err) {
      this.logger.warn(`Dispatch falhou pra corrida ${corrida.id}, seguindo disponível pra atribuição manual: ${(err as Error).message}`);
    }
  }

  private async agendarDispatchFollowUp(corridaId: string, delaySeg: number): Promise<void> {
    try {
      await this.dispatchFollowUpQueue.add('follow-up', { corridaId }, { delay: Math.max(1, Math.round(delaySeg)) * 1000 });
    } catch (err) {
      this.logger.warn(`Falha ao agendar follow-up de despacho pra corrida ${corridaId}: ${(err as Error).message}`);
    }
  }

  // Gate Enterprise — executado pelo DispatchFollowUpProcessor a cada tick da
  // cadeia de uma corrida. Idempotente/autolimitado: para de se reagendar
  // assim que a corrida sai de BUSCANDO_MOTORISTA (aceite, cancelamento) ou
  // quando a janela termina com o cancelamento automático desligado.
  // P0-08 / RN-053 — a cada tick: (1) janela da busca contada do início do
  // despacho, com espaço pra TODAS as expansões configuradas; (2) expansão
  // pela onda devida no instante atual (não "uma por tick" — os ticks agora
  // também vencem ofertas); (3) oferta de cada convocado com timer próprio:
  // a que venceu sai da lista e a corrida passa ao próximo elegível.
  // `reagendar=false` (repasse imediato da recusa, P1-02): roda um passo da
  // busca fora da cadeia de jobs, sem criar uma segunda cadeia.
  async processarDispatchFollowUp(corridaId: string, opts: { reagendar?: boolean } = {}): Promise<void> {
    const reagendar = opts.reagendar !== false;
    const corrida = await this.corridasRepository.findOne({ where: { id: corridaId } });
    if (!corrida || corrida.status !== CorridaStatus.BUSCANDO_MOTORISTA) return;

    const [cfg, gerais] = await Promise.all([
      this.dispatchService.resolveEffectiveDispatchConfig(corrida.tenantId, corrida.categoriaId ?? null),
      this.dispatchService.getGerais(corrida.tenantId),
    ]);

    const tempo = await this.tempoDoDespacho(corridaId);
    if (!tempo) return;
    const janelaSeg = janelaBuscaSeg(cfg);

    if (tempo.decorridoSeg >= janelaSeg) {
      if (gerais.cancelarAutomaticamenteExpiradas === false) return; // expirou mas fica disponível pra atribuição manual
      await this.cancelarPorMotoristaNaoEncontrado(corrida);
      return;
    }

    const inicioEpoch = tempo.agoraEpoch - tempo.decorridoSeg;
    const { ativos, vencidos } = particionarConvocados({
      convocados: corrida.motoristasConvocados ?? [], ofertas: corrida.ofertasEnviadasEm,
      agoraEpoch: tempo.agoraEpoch, inicioEpoch, tempoAceiteSeg: cfg.tempoAceiteSeg, janelaSeg,
    });

    const ondaAnterior = corrida.dispatchWave ?? 0;
    // Meio segundo de folga: o job dispara `delay` depois do UPDATE que gravou
    // o início, mas o relógio do Postgres pode ler um tantinho antes.
    const onda = Math.max(ondaAnterior, ondaDevida(cfg, tempo.decorridoSeg + 0.5));
    const raioAnterior = Number(corrida.raioAtualKm ?? cfg.raioInicialKm);
    const novoRaio = Math.max(raioAnterior, raioDaOnda(cfg, onda));
    const expandiu = novoRaio > raioAnterior;

    let novos: string[] = [];
    let metodo = corrida.metodoDespacho ?? cfg.metodo;
    if (expandiu || ativos.length === 0) {
      const [ocupados, corridasHoje] = await Promise.all([
        this.motoristasOcupados(corrida.tenantId),
        this.corridasHojePorMotorista(corrida.tenantId),
      ]);
      // RN-053 — quem deixou a oferta vencer ou recusou nunca é reconvocado
      // nesta busca (antes, quem recusou só ficava de fora com
      // reencaminharRecusadas=false; a flag agora controla o repasse
      // imediato na recusa — ver recusar()).
      const excluirIds = new Set<string>([
        ...ativos, ...vencidos, ...(corrida.motoristasExpiraram ?? []), ...(corrida.motoristasRecusaram ?? []),
      ]);
      const resultado = await this.dispatchService.resolve({
        tenantId: corrida.tenantId, origemLat: corrida.origemLat, origemLng: corrida.origemLng,
        categoriaId: corrida.categoriaId, serviceOptionIds: corrida.serviceOptionIds,
        ocupados, excluirIds, raioAtualKm: novoRaio, corridasHojePorMotorista: corridasHoje,
      });
      metodo = resultado.metodo;
      // Oferta sequencial (todo método exceto Oferta Aberta): enquanto o
      // convocado da vez ainda tem oferta válida, ninguém mais é chamado.
      const sequencial = (resultado.algoritmoAplicado ?? resultado.metodo) !== 'OFERTA_ABERTA';
      novos = sequencial && ativos.length > 0 ? [] : resultado.convocados.filter((id) => !excluirIds.has(id));
    }

    if (expandiu || novos.length > 0 || vencidos.length > 0) {
      const ofertas = { ...(corrida.ofertasEnviadasEm ?? {}) };
      for (const id of novos) ofertas[id] = tempo.agoraEpoch;
      const expiraram = [...new Set([...(corrida.motoristasExpiraram ?? []), ...vencidos])];
      // Concorrência otimista: só grava se a lista de convocados ainda for a
      // que foi lida (um aceite/recusa no meio do tick não é sobrescrito — o
      // tick seguinte recalcula a partir do estado novo).
      const snapshot = JSON.stringify(corrida.motoristasConvocados ?? []);
      const claim = await this.corridasRepository.update(
        {
          id: corridaId, status: CorridaStatus.BUSCANDO_MOTORISTA,
          motoristasConvocados: Raw((col) => `COALESCE(${col}, '[]'::jsonb) = :snapshot::jsonb`, { snapshot }),
        } as any,
        {
          status: CorridaStatus.BUSCANDO_MOTORISTA, raioAtualKm: novoRaio, dispatchWave: onda,
          motoristasConvocados: [...ativos, ...novos], ofertasEnviadasEm: ofertas, motoristasExpiraram: expiraram,
        },
      );

      if (!claim.affected) {
        if (reagendar) await this.agendarDispatchFollowUp(corridaId, 1);
        return;
      }
      if (expandiu) {
        this.metricsService.incDispatchWaveExpanded(metodo);
        if (gerais.registrarHistoricoDistribuicao !== false) {
          void this.rideEventsService.registrar({
            rideId: corridaId, tenantId: corrida.tenantId, event: 'DISPATCH_WAVE_EXPANDED',
            metadata: { raioAnteriorKm: raioAnterior, raioNovoKm: novoRaio, novosConvocados: novos, metodo, onda },
          });
        }
      }
      if (novos.length > 0) await this.notificarMotoristasConvocados(corridaId, corrida.tenantId, novos);
    }

    // Sempre reagenda até a corrida ser aceita/cancelada/expirar de vez: o
    // próximo tick é o primeiro entre a próxima expansão, o vencimento da
    // oferta ativa mais curta e o fim da janela.
    const restantes = [
      ...ativos.map((id) => segundosRestantesOferta({
        ofertas: corrida.ofertasEnviadasEm, motoristaId: id, agoraEpoch: tempo.agoraEpoch, inicioEpoch, tempoAceiteSeg: cfg.tempoAceiteSeg, janelaSeg,
      })),
      ...(novos.length > 0 ? [cfg.tempoAceiteSeg] : []),
    ];
    if (!reagendar) return;
    await this.agendarDispatchFollowUp(corridaId, this.proximoTickDespachoSeg(cfg, tempo.decorridoSeg, onda, restantes));
  }

  // Primeiro evento futuro da busca, em segundos a partir de `decorridoSeg`:
  // próxima expansão de raio, vencimento da oferta mais curta ou fim da janela.
  private proximoTickDespachoSeg(cfg: EffectiveDispatchConfig, decorridoSeg: number, onda: number, restantesOfertasSeg: number[]): number {
    const candidatos = [janelaBuscaSeg(cfg) - decorridoSeg, ...restantesOfertasSeg];
    if (onda < totalExpansoes(cfg)) candidatos.push((onda + 1) * Math.max(1, Number(cfg.tempoEntreExpansoesSeg)) - decorridoSeg);
    return Math.max(1, Math.ceil(Math.min(...candidatos)));
  }

  // Fim da janela sem aceite (cancelarAutomaticamenteExpiradas=true): cancela
  // como MOTORISTA_NAO_ENCONTRADO, reverte o pagamento e avisa o app.
  private async cancelarPorMotoristaNaoEncontrado(corrida: Corrida): Promise<void> {
    const corridaId = corrida.id;
    const claim = await this.corridasRepository.update(
      { id: corridaId, status: In([CorridaStatus.SOLICITADA, CorridaStatus.AGUARDANDO_PAGAMENTO, CorridaStatus.BUSCANDO_MOTORISTA]) } as any,
      {
        status: CorridaStatus.CANCELADA, cancelamentoMotivo: CancelamentoMotivo.MOTORISTA_NAO_ENCONTRADO,
        cancelamentoDescricao: 'Nenhum motorista aceitou dentro da janela de despacho configurada.', canceladoAt: new Date(),
      },
    );
    if (!claim.affected) return;
    this.metricsService.incDispatchAutoCancelled();
    const atualizada = await this.findOne(corridaId).catch(() => null);
    if (!atualizada) return;
    await this.reverterPagamento(atualizada).catch((err) => this.logger.warn(`Reversão de pagamento falhou (corrida ${corridaId}): ${(err as Error).message}`));
    this.eventsGateway.broadcastToRide(corridaId, 'ride.cancelled', { corridaId, motivo: CancelamentoMotivo.MOTORISTA_NAO_ENCONTRADO });
    void this.rideEventsService.registrar({
      rideId: corridaId, tenantId: corrida.tenantId, event: 'RIDE_CANCELLED',
      metadata: { motivo: CancelamentoMotivo.MOTORISTA_NAO_ENCONTRADO, automatico: true },
    });
    // P0-22 / PUSH-03 — antes só o WS avisava: com o app fechado o
    // passageiro nunca sabia que a busca tinha acabado.
    await this.notificarPassageiroSemMotorista(atualizada).catch((err) =>
      this.logger.warn(`Push "sem motorista" falhou (corrida ${corridaId}): ${(err as Error).message}`),
    );
  }

  // P0-22 — destinatário do push/inbox do passageiro é a CONTA (userId, o
  // `sub` do JWT que lê /notifications); passageiro sem conta (cadastrado
  // pelo painel) não tem inbox nem token.
  private async passageiroDestinatario(corrida: Corrida): Promise<{ userId: string; fcmToken?: string } | null> {
    if (!corrida.passageiroId) return null;
    const passageiro = await this.passageirosRepository.findOne({ where: { id: corrida.passageiroId } });
    if (!passageiro?.userId) return null;
    return { userId: passageiro.userId, fcmToken: passageiro.fcmToken ?? undefined };
  }

  private async notificarPassageiroSemMotorista(corrida: Corrida): Promise<void> {
    const dest = await this.passageiroDestinatario(corrida);
    if (!dest) return;
    await this.notificationsService.notifyNoDriverFound(dest.fcmToken, dest.userId, corrida.tenantId, corrida.id);
  }

  private async notificarPassageiroCancelamento(corrida: Corrida, motivo: CancelamentoMotivo): Promise<void> {
    const dest = await this.passageiroDestinatario(corrida);
    if (!dest) return;
    // Cancelamento manual com motivo "sem motorista" (operação) abre a mesma
    // tela de tentar de novo que o fim automático da janela.
    if (motivo === CancelamentoMotivo.MOTORISTA_NAO_ENCONTRADO) {
      await this.notificationsService.notifyNoDriverFound(dest.fcmToken, dest.userId, corrida.tenantId, corrida.id);
      return;
    }
    await this.notificationsService.notifyRideCancelled(
      dest.fcmToken, dest.userId, corrida.tenantId, corrida.id, CANCELAMENTO_MOTIVO_LABEL[motivo] ?? motivo, motivo,
    );
  }

  // Gate Enterprise (Fila Rotativa — critério MENOS_CORRIDAS_DIA): contagem
  // de corridas de hoje por motorista, calculada aqui (não dentro do
  // DispatchModule — mesmo motivo de `motoristasOcupados`, evita import
  // circular CorridasModule↔DispatchModule).
  private async corridasHojePorMotorista(tenantId: string): Promise<Map<string, number>> {
    const inicioDoDia = new Date();
    inicioDoDia.setHours(0, 0, 0, 0);
    const rows = await this.corridasRepository
      .createQueryBuilder('c')
      .select('c.motorista_id', 'motoristaId')
      .addSelect('COUNT(*)', 'total')
      .where('c.tenant_id = :tenantId', { tenantId })
      .andWhere('c.motorista_id IS NOT NULL')
      .andWhere('c.created_at >= :inicio', { inicio: inicioDoDia })
      .groupBy('c.motorista_id')
      .getRawMany();
    return new Map(rows.map((r) => [r.motoristaId, Number(r.total)]));
  }

  // Chamado só por WebhooksService quando o Payment de uma corrida com Pix
  // pendente é confirmado — nunca por um endpoint direto (confirmação de
  // pagamento é sempre gatilho do gateway). Idempotente: corrida que já saiu
  // de SOLICITADA/AGUARDANDO_PAGAMENTO (já despachada, cancelada etc.) é no-op.
  async iniciarDespachoSeAprovado(rideId: string): Promise<void> {
    const corrida = await this.corridasRepository.findOne({ where: { id: rideId } });
    if (!corrida || !STATUS_PRE_DESPACHO.includes(corrida.status) || corrida.pagamentoStatus === PagamentoStatus.APROVADO) return;
    await this.corridasRepository.update(rideId, { pagamentoStatus: PagamentoStatus.APROVADO });
    await this.iniciarDespacho(await this.findOne(rideId));
  }

  // ─── Pagamento da corrida (Etapa 2) ─────────────────────────────────────

  /**
   * P0-04 / RN-047 — aplica na corrida o resultado da cobrança do cartão:
   * GARANTIDO (pré-autorizado) → despacho; RECUSADO → `pagamento_status`
   * RECUSADO, push ao passageiro (PUSH-04) e a corrida aguarda nova tentativa
   * na MESMA corrida (F3-13) até PAGAMENTO_RECUSADO_JANELA_MIN, quando o
   * worker a cancela; PENDENTE (resultado incerto) → sem despacho até a
   * conciliação confirmar.
   */
  private async aplicarResultadoCobranca(rideId: string, situacao: SituacaoCobrancaCorrida, motivo?: string): Promise<void> {
    if (situacao === 'GARANTIDO') {
      await this.corridasRepository.update(rideId, { pagamentoStatus: PagamentoStatus.APROVADO });
      await this.iniciarDespacho(await this.findOne(rideId));
      return;
    }
    if (situacao === 'RECUSADO') {
      await this.corridasRepository.update(rideId, { pagamentoStatus: PagamentoStatus.RECUSADO });
      const corrida = await this.findOne(rideId);
      this.eventsGateway.broadcastToRide(rideId, 'ride.payment.updated', { corridaId: rideId, pagamentoStatus: PagamentoStatus.RECUSADO, motivo: motivo ?? null });
      void this.notificarPassageiroPagamento(corrida, 'RECUSADO', motivo);
      return;
    }
    await this.corridasRepository.update(rideId, { pagamentoStatus: PagamentoStatus.PENDENTE });
  }

  /**
   * P0-06 / RN-050 — motorista só aceita (e a corrida só vai a
   * BUSCANDO_MOTORISTA pelo PATCH genérico) com o pagamento garantido.
   * Exceções: dinheiro (recebido na entrega) e Pix (pós-pago, D3).
   */
  private assertPagamentoGarantido(corrida: Corrida): void {
    const metodo = corrida.pagamentoMetodo;
    if (!metodo || metodo === PagamentoMetodo.DINHEIRO || metodo === PagamentoMetodo.PIX) return;
    if (corrida.pagamentoStatus !== PagamentoStatus.APROVADO) {
      throw new ConflictException({ code: 'PAGAMENTO_NAO_CONFIRMADO', message: 'O pagamento desta corrida ainda não foi confirmado.' });
    }
  }

  // PUSH-04 — pagamento recusado, estornado ou Pix a pagar/vencido → passageiro.
  private async notificarPassageiroPagamento(
    corrida: Corrida, tipo: 'RECUSADO' | 'ESTORNADO' | 'ESTORNO_PENDENTE' | 'PIX_GERADO' | 'PIX_EXPIRADO' | 'PIX_PAGO', detalhe?: string,
  ): Promise<void> {
    const passageiro = await this.passageirosRepository.findOne({ where: { id: corrida.passageiroId } });
    if (!passageiro?.userId) return;
    const valor = corrida.valorTotal != null ? ` de R$ ${Number(corrida.valorTotal).toFixed(2).replace('.', ',')}` : '';
    const textos: Record<typeof tipo, [string, string]> = {
      RECUSADO: ['Pagamento recusado', `O pagamento da sua corrida foi recusado${detalhe ? ` (${detalhe})` : ''}. Tente outro cartão ou pague com Pix.`],
      ESTORNADO: ['Pagamento estornado', 'O valor da sua corrida cancelada foi estornado para o seu meio de pagamento.'],
      ESTORNO_PENDENTE: ['Estorno em processamento', 'Sua corrida foi cancelada e o estorno está sendo processado. Avisaremos quando concluir.'],
      PIX_GERADO: ['Pague sua corrida com Pix', `Seu Pix${valor} está pronto. Abra o app para copiar o código.`],
      PIX_EXPIRADO: ['Pix vencido', 'O Pix da sua corrida venceu. Gere um novo no app para quitar a corrida.'],
      PIX_PAGO: ['Pix confirmado', 'Recebemos o pagamento da sua corrida. Obrigado!'],
    };
    const [titulo, corpo] = textos[tipo];
    await this.notificationsService.sendPush(
      passageiro.userId, corrida.tenantId, titulo, corpo, passageiro.fcmToken ?? undefined,
      { rideId: corrida.id, type: `PAYMENT_${tipo}` }, { channelId: 'media_prioridade' },
    ).catch((err) => this.logger.warn(`Push de pagamento (${tipo}) falhou na corrida ${corrida.id}: ${(err as Error).message}`));
  }

  /**
   * Efeitos de mudança de status de pagamento vindos do webhook assinado, da
   * consulta ao gateway ou do worker de pendências (só referência CORRIDA —
   * mensalidade/diária são do BillingPlansService).
   */
  async aplicarEfeitosPagamento(efeitos: EfeitoPagamento[]): Promise<void> {
    for (const ef of efeitos) {
      if (ef.referenciaTipo !== ReferenciaPagamento.CORRIDA || !ef.rideId) continue;
      const corrida = await this.corridasRepository.findOne({ where: { id: ef.rideId } });
      if (!corrida) continue;
      try {
        switch (ef.status) {
          case GatewayPaymentStatus.AUTORIZADO:
          case GatewayPaymentStatus.APROVADO:
            if (STATUS_PRE_DESPACHO.includes(corrida.status)) {
              await this.iniciarDespachoSeAprovado(corrida.id);
            } else if (corrida.status === CorridaStatus.CANCELADA && ef.status === GatewayPaymentStatus.APROVADO && corrida.pagamentoMetodo === PagamentoMetodo.PIX) {
              // P0-07 — Pix pago depois de a corrida ser cancelada: devolve.
              await this.paymentsService.reverterPorCancelamentoCorrida(corrida.id);
            } else if (corrida.pagamentoMetodo === PagamentoMetodo.PIX && ef.status === GatewayPaymentStatus.APROVADO) {
              await this.corridasRepository.update(corrida.id, { pagamentoStatus: PagamentoStatus.APROVADO });
              void this.notificarPassageiroPagamento(corrida, 'PIX_PAGO');
            }
            break;
          case GatewayPaymentStatus.RECUSADO:
            if (STATUS_PRE_DESPACHO.includes(corrida.status)) await this.aplicarResultadoCobranca(corrida.id, 'RECUSADO');
            break;
          case GatewayPaymentStatus.ESTORNADO:
          case GatewayPaymentStatus.CANCELADO:
            if (corrida.pagamentoStatus === PagamentoStatus.ESTORNO_PENDENTE || corrida.status === CorridaStatus.CANCELADA) {
              await this.corridasRepository.update(corrida.id, { pagamentoStatus: PagamentoStatus.ESTORNADO });
              if (ef.anterior === GatewayPaymentStatus.ESTORNO_PENDENTE || ef.status === GatewayPaymentStatus.ESTORNADO) {
                void this.notificarPassageiroPagamento(corrida, 'ESTORNADO');
              }
            }
            break;
          case GatewayPaymentStatus.EXPIRADO:
            void this.notificarPassageiroPagamento(corrida, 'PIX_EXPIRADO');
            break;
          default:
            break;
        }
        this.eventsGateway.broadcastToRide(corrida.id, 'ride.payment.updated', { corridaId: corrida.id, pagamentoStatus: ef.status });
      } catch (err) {
        this.logger.warn(`Efeito de pagamento ${ef.paymentId} (${ef.status}) na corrida ${corrida.id} falhou: ${(err as Error).message}`);
      }
    }
  }

  /** F3-13 — recusa sem nova tentativa dentro da janela → corrida cancelada. */
  async cancelarRecusasExpiradas(): Promise<number> {
    const limite = new Date(Date.now() - PAGAMENTO_RECUSADO_JANELA_MIN * 60_000);
    const corridas = await this.corridasRepository.find({
      where: { status: In(STATUS_PRE_DESPACHO), pagamentoStatus: PagamentoStatus.RECUSADO, updatedAt: LessThanOrEqual(limite) } as any,
      take: 50,
    });
    let n = 0;
    for (const c of corridas) {
      const claim = await this.corridasRepository.update(
        { id: c.id, status: In(STATUS_PRE_DESPACHO), pagamentoStatus: PagamentoStatus.RECUSADO } as any,
        { status: CorridaStatus.CANCELADA, cancelamentoMotivo: CancelamentoMotivo.PAGAMENTO_RECUSADO, cancelamentoDescricao: 'Pagamento recusado e nenhuma nova tentativa no prazo.', canceladoAt: new Date() },
      );
      if (!claim.affected) continue;
      n++;
      this.eventsGateway.broadcastToRide(c.id, 'ride.cancelled', { corridaId: c.id, motivo: CancelamentoMotivo.PAGAMENTO_RECUSADO });
      void this.rideEventsService.registrar({ rideId: c.id, tenantId: c.tenantId, event: 'RIDE_CANCELLED', metadata: { motivo: CancelamentoMotivo.PAGAMENTO_RECUSADO, automatico: true } });
    }
    return n;
  }

  /** Visão do pagamento da corrida para o próprio passageiro (TELA-18/19/20, F3-16). */
  async getPagamentoComoPassageiro(corridaId: string, userId: string) {
    const corrida = await this.findOneComoPassageiro(corridaId, userId);
    const p = await this.paymentsService.findByRideId(corrida.id);
    return {
      corridaId: corrida.id,
      metodo: corrida.pagamentoMetodo ?? null,
      pagamentoStatus: corrida.pagamentoStatus,
      status: p?.status ?? null,
      valor: p ? Number(p.amount) : null,
      cartaoId: p?.cartaoId ?? null,
      pixQrCode: p?.pixQrCode ?? null,
      pixPayload: p?.pixPayload ?? null,
      pixExpiraEm: p?.pixExpiraEm ?? null,
      motivoRecusa: p?.status === GatewayPaymentStatus.RECUSADO ? p.ultimoErro : null,
      podeTentarNovamente: STATUS_PRE_DESPACHO.includes(corrida.status) && corrida.pagamentoStatus === PagamentoStatus.RECUSADO,
    };
  }

  /** F3-13 — nova tentativa na MESMA corrida (outro cartão ou Pix pós-pago). */
  async novaTentativaPagamento(corridaId: string, userId: string, metodo: PagamentoMetodo, cartaoId?: string | null) {
    const corrida = await this.findOneComoPassageiro(corridaId, userId);
    if (!STATUS_PRE_DESPACHO.includes(corrida.status) || corrida.pagamentoStatus !== PagamentoStatus.RECUSADO) {
      throw new BadRequestException('Esta corrida não está aguardando nova tentativa de pagamento.');
    }
    const passageiro = await this.passageirosRepository.findOne({ where: { id: corrida.passageiroId } });
    if (this.metodosCorrida) await this.metodosCorrida.assertMetodoDisponivel(corrida.tenantId, metodo, passageiro ?? undefined);
    const gatewayMetodo = metodo === PagamentoMetodo.PIX ? GatewayPaymentMethod.PIX
      : metodo === PagamentoMetodo.CARTAO_CREDITO ? GatewayPaymentMethod.CARTAO_CREDITO
        : metodo === PagamentoMetodo.CARTAO_DEBITO ? GatewayPaymentMethod.CARTAO_DEBITO : null;
    if (!gatewayMetodo) throw new BadRequestException('Nova tentativa aceita só cartão ou Pix.');
    const resultado = await this.paymentsService.novaTentativaCorrida(corrida.id, corrida.passageiroId, { metodo: gatewayMetodo, cartaoId });
    await this.corridasRepository.update(corrida.id, { pagamentoMetodo: metodo });
    if (metodo === PagamentoMetodo.PIX) {
      // D3 — Pix pós-pago: despacha já, mas o status real do pagamento segue
      // PENDENTE até o gateway confirmar (F3-16 — nunca "aprovado" antes).
      await this.corridasRepository.update(corrida.id, { pagamentoStatus: PagamentoStatus.PENDENTE });
      await this.iniciarDespacho(await this.findOne(corrida.id));
      return this.getPagamentoComoPassageiro(corrida.id, userId);
    }
    await this.aplicarResultadoCobranca(corrida.id, resultado.situacao, resultado.motivo);
    return this.getPagamentoComoPassageiro(corrida.id, userId);
  }

  /** CAP-11 — reemite o Pix pós-pago vencido. */
  async reemitirPixComoPassageiro(corridaId: string, userId: string) {
    const corrida = await this.findOneComoPassageiro(corridaId, userId);
    await this.paymentsService.reemitirPixCorrida(corrida.id, corrida.passageiroId);
    return this.getPagamentoComoPassageiro(corrida.id, userId);
  }

  // Reversão do pagamento no cancelamento — chamado por cancelar() abaixo,
  // best-effort (nunca impede o cancelamento em si de acontecer).
  // Missão Enterprise Gold (achado C2 — Regras Operacionais, `aplicarMulta`/
  // `permitirCancelamentoSemMulta`) — calcula a multa real (ver
  // custom-service-operational-rules.ts) sobre os serviços de fato anexados
  // à corrida (filtrados por tenant, mesmo cuidado do achado A) e debita da
  // carteira do passageiro. Registra o valor cobrado na própria Corrida
  // (mesmo se R$ 0,00 — deixa explícito que a regra rodou) e audita.
  private async aplicarMultaCancelamento(corrida: Corrida): Promise<void> {
    const servicos = await this.customServicesRepository.find({
      where: { id: In(corrida.serviceOptionIds as string[]), tenantId: corrida.tenantId },
    });
    const { valor, detalhe } = calcularMultaCancelamento(servicos);
    if (valor <= 0) return;
    const cobrado = await this.walletsService.debitarSaldoInterno(
      corrida.passageiroId, valor, `Multa de cancelamento — corrida ${corrida.id} (${detalhe.join('; ')})`, corrida.tenantId,
    );
    await this.corridasRepository.update(corrida.id, {
      multaCancelamentoValor: cobrado,
      multaCancelamentoMotivo: detalhe.join('; '),
    });
  }

  private async reverterPagamento(corrida: Corrida): Promise<void> {
    switch (corrida.pagamentoMetodo) {
      case PagamentoMetodo.CARTEIRA_DIGITAL:
        if (corrida.carteiraReservaValor) {
          await this.walletsService.liberarSaldoInterno(corrida.passageiroId, Number(corrida.carteiraReservaValor), `Corrida ${corrida.id} cancelada`, corrida.tenantId);
        }
        break;
      case PagamentoMetodo.CARTAO_CREDITO:
      case PagamentoMetodo.CARTAO_DEBITO:
      case PagamentoMetodo.PIX: {
        // P0-05 / RN-052 — `pagamento_status` da corrida acompanha o estorno
        // real: ESTORNADO só quando o gateway confirmou; senão
        // ESTORNO_PENDENTE (o worker repete e avisa o passageiro ao concluir).
        const final = await this.paymentsService.reverterPorCancelamentoCorrida(corrida.id);
        if (final === GatewayPaymentStatus.ESTORNO_PENDENTE) {
          await this.corridasRepository.update(corrida.id, { pagamentoStatus: PagamentoStatus.ESTORNO_PENDENTE });
          void this.notificarPassageiroPagamento(corrida, 'ESTORNO_PENDENTE');
        } else if (final === GatewayPaymentStatus.ESTORNADO || (final === GatewayPaymentStatus.CANCELADO && corrida.pagamentoStatus === PagamentoStatus.APROVADO)) {
          await this.corridasRepository.update(corrida.id, { pagamentoStatus: PagamentoStatus.ESTORNADO });
          if (final === GatewayPaymentStatus.ESTORNADO) void this.notificarPassageiroPagamento(corrida, 'ESTORNADO');
        }
        break;
      }
      default:
        break; // DINHEIRO — nada pra reverter
    }
  }

  // BR-SOUND-003/008 (Central de Som de Notificação): antes disto, um
  // motorista só sabia de uma oferta nova enquanto o app estivesse vivo e
  // "pollando" GET /corridas/oferta-pendente a cada 5s (useIncomingRideOffer.ts)
  // — com o app fechado/tela bloqueada não existia aviso nenhum. O push aqui
  // é só o "despertador"; a fonte de verdade da oferta continua sendo aquele
  // polling (o app resolve o estado real ao reabrir, sem risco de divergir
  // do push). channelId por som (`ride_<soundId>`) porque o Android trava o
  // som de um canal de notificação depois de criado — ver
  // ensureAndroidChannels em usePushNotifications.ts, que já cria um canal
  // pra cada um dos 10 sons possíveis na inicialização do app. Nunca derruba
  // a criação da corrida (mesma politica de fail-open do bloco de dispatch
  // acima, que já envolve esta chamada em try/catch).
  private async notificarMotoristasConvocados(rideId: string, tenantId: string, convocados: string[]): Promise<void> {
    if (convocados.length === 0) return;
    const motoristas = await this.motoristasRepository.find({ where: { id: In(convocados) } });
    const userIds = motoristas.map((m) => m.userId).filter((id): id is string => !!id);
    if (userIds.length === 0) return;
    const users = await this.usersRepository.find({ where: { id: In(userIds) }, select: { id: true, newRideSoundId: true } });
    const soundByUserId = new Map(users.map((u) => [u.id, u.newRideSoundId]));
    // COMP-F4-03 — aviso em tempo real na sala pessoal do motorista (antes o
    // app só descobria a oferta no polling de 5 s). Só o id: o app busca a
    // oferta no endpoint de sempre, que é quem valida a janela e a posse.
    for (const userId of userIds) this.eventsGateway.notifyUser(userId, 'ride.offer', { corridaId: rideId });
    await Promise.all(
      motoristas
        .filter((m) => m.fcmToken && m.userId)
        .map((m) => this.notificationsService.notifyNewRideOffer(
          m.fcmToken!, m.userId!, tenantId, rideId, soundByUserId.get(m.userId!) ?? 'priority_ring',
        )),
    );
  }

  private async motoristasOcupados(tenantId: string): Promise<Set<string>> {
    const rows = await this.corridasRepository
      .createQueryBuilder('c')
      .select('DISTINCT c.motorista_id', 'motoristaId')
      .where('c.tenant_id = :tenantId', { tenantId })
      .andWhere('c.motorista_id IS NOT NULL')
      .andWhere('c.status IN (:...statuses)', { statuses: OCUPADO_STATUSES })
      .getRawMany();
    return new Set(rows.map((r) => r.motoristaId));
  }

  // Hardening P-03: rota administrativa. Só papel admin (enforçado no
  // controller) + escopo de tenant (findOne com requester). O DTO já foi
  // reduzido a metadados de exibição (distanciaKm/duracaoMinutos) — dinheiro,
  // status de pagamento, motorista/veículo e avaliações NÃO passam mais por
  // aqui, cada um tem seu fluxo guardado. Whitelist reforça no service.
  async update(id: string, dto: UpdateCorridaDto, requester?: RequestingUser & { sub?: string }): Promise<Corrida> {
    const atual = requester ? await this.findOne(id, requester) : await this.findOne(id);

    const CAMPOS_PERMITIDOS = new Set(['distanciaKm', 'duracaoMinutos']);
    const patch: Record<string, unknown> = {};
    for (const [chave, valor] of Object.entries(dto)) {
      if (valor === undefined || !CAMPOS_PERMITIDOS.has(chave)) continue;
      patch[chave] = valor;
    }
    if (Object.keys(patch).length > 0) {
      await this.corridasRepository.update(id, patch);
      void this.rideEventsService.registrar({
        rideId: id, tenantId: atual.tenantId, event: 'SECURITY_EVENT',
        metadata: { tipo: 'CORRIDA_METADADOS_EDITADOS', por: requester?.sub ?? null, papel: requester?.role ?? null, campos: Object.keys(patch), valores: patch },
      }).catch(() => {});
    }
    return this.findOne(id);
  }

  // RN-10 (Leilão — "Aceitou Primeiro"): motoristas elegíveis podem receber a
  // oferta simultaneamente (ver DispatchService.resolve(), método OFERTA_ABERTA);
  // a corrida pertence ao primeiro que aceitar. Antes desta implementação, o
  // método fazia um findOne() e só depois um update() separado — duas
  // requisições concorrentes (dois motoristas aceitando ao mesmo tempo) podiam
  // ambas passar pela checagem de status antes que a primeira escrita fosse
  // commitada. Corrigido com um UPDATE condicional único e atômico: só afeta
  // linha nenhuma se o status já não for mais SOLICITADA/BUSCANDO_MOTORISTA —
  // o banco arbitra a corrida, não o código da aplicação.
  // Split 2 — as 4 notificações ao passageiro (aceite/chegada/início/fim) já
  // existiam prontas em NotificationsService desde antes deste pass, mas
  // nenhuma era chamada por nenhum fluxo real. Cada uma é best-effort/
  // silenciosa: falha de push nunca desfaz a transição de status em si, só
  // fica visível no log.
  // P0-21 (Etapa 7): a notificação é gravada/entregue pelo `users.id` do
  // passageiro (passageiro.userId) — antes ia `passageiro.id`, então a linha
  // em `notifications` nunca aparecia em GET /notifications (filtra pelo
  // user_id do JWT) nem chegava na sala WS pessoal. Passageiro sem conta
  // (avulso da Central de Atendimento, userId null) não tem caixa de
  // notificações — não notifica.
  private async notificarPassageiroAceite(corrida: Corrida, motoristaId: string): Promise<void> {
    const [passageiro, motorista] = await Promise.all([
      this.passageirosRepository.findOne({ where: { id: corrida.passageiroId } }),
      this.motoristasRepository.findOne({ where: { id: motoristaId } }),
    ]);
    if (!passageiro?.userId) return;
    await this.notificationsService.notifyRideAccepted(
      passageiro.fcmToken ?? undefined, passageiro.userId, corrida.tenantId, corrida.id, motorista?.name ?? 'Motorista',
    );
  }

  // PUSH-01 — antes só o aceite e a chegada avisavam o passageiro; a saída
  // do motorista para o embarque não gerava push (conta do passageiro,
  // userId — mesmo padrão do P0-21).
  private async notificarPassageiroACaminho(corrida: Corrida): Promise<void> {
    const [passageiro, motorista] = await Promise.all([
      this.passageirosRepository.findOne({ where: { id: corrida.passageiroId } }),
      corrida.motoristaId ? this.motoristasRepository.findOne({ where: { id: corrida.motoristaId } }) : Promise.resolve(null),
    ]);
    if (!passageiro?.userId) return;
    await this.notificationsService.notifyDriverEnRoute(
      passageiro.fcmToken ?? undefined, passageiro.userId, corrida.tenantId, corrida.id, motorista?.name?.split(' ')[0] ?? 'Seu motorista',
    );
  }

  private async notificarPassageiroChegada(corrida: Corrida): Promise<void> {
    const passageiro = await this.passageirosRepository.findOne({ where: { id: corrida.passageiroId } });
    if (!passageiro?.userId) return;
    await this.notificationsService.notifyDriverArrived(passageiro.fcmToken ?? undefined, passageiro.userId, corrida.tenantId, corrida.id);
  }

  private async notificarPassageiroInicio(corrida: Corrida): Promise<void> {
    const passageiro = await this.passageirosRepository.findOne({ where: { id: corrida.passageiroId } });
    if (!passageiro?.userId) return;
    await this.notificationsService.notifyRideStarted(passageiro.fcmToken ?? undefined, passageiro.userId, corrida.tenantId, corrida.id);
  }

  private async notificarPassageiroFinalizacao(corrida: Corrida, valorTotal: number): Promise<void> {
    const passageiro = await this.passageirosRepository.findOne({ where: { id: corrida.passageiroId } });
    if (!passageiro?.userId) return;
    await this.notificationsService.notifyRideFinished(
      passageiro.fcmToken ?? undefined, passageiro.userId, corrida.tenantId, corrida.id, valorTotal.toFixed(2),
    );
  }

  // Janela de aceite da oferta (BR-CORRIDA-EXP-001/002/003) — segundos
  // decorridos desde o INÍCIO DO DESPACHO (P0-08; antes era desde a criação,
  // o que fazia a espera do Pix/aprovação operacional comer a janela),
  // calculados DENTRO do próprio Postgres, nunca comparando uma coluna lida
  // via TypeORM contra Date.now() do Node — achado ao vivo: `created_at` é
  // `timestamp without time zone` numa sessão com TIMEZONE
  // America/Sao_Paulo, e o driver pg lê o valor de volta como se já fosse
  // UTC, sem reaplicar o offset — todo Date lido assim fica ~3h atrasado.
  // `agora` (epoch do Postgres) acompanha pra comparar com
  // `ofertas_enviadas_em`, que também é gravado com o relógio do banco.
  // `getOfertaPendente` (exibição) e `aceitar` (reforço) usam ESTE mesmo
  // cálculo — uma única regra, sem margem pra UI e backend discordarem.
  private async tempoDoDespacho(corridaId: string): Promise<{ decorridoSeg: number; agoraEpoch: number } | null> {
    const rows = await this.corridasRepository.manager.query(
      `SELECT EXTRACT(EPOCH FROM (now() - COALESCE(despacho_iniciado_at, created_at))) AS elapsed,
              EXTRACT(EPOCH FROM now()) AS agora
         FROM corridas WHERE id = $1`,
      [corridaId],
    );
    if (!rows?.length) return null;
    const decorridoSeg = Number(rows[0].elapsed);
    const agoraEpoch = rows[0].agora != null ? Number(rows[0].agora) : Date.now() / 1000;
    return { decorridoSeg, agoraEpoch };
  }

  // Relógio do Postgres em epoch (s) — carimbo das ofertas (ofertas_enviadas_em).
  private async agoraEpochDb(): Promise<number> {
    const rows = await this.corridasRepository.manager.query(`SELECT EXTRACT(EPOCH FROM now()) AS agora`);
    const agora = Number(rows?.[0]?.agora);
    return Number.isFinite(agora) ? agora : Date.now() / 1000;
  }

  // Segundos que restam na oferta DESTE motorista (timer próprio, limitado
  // pelo fim da janela da busca) — mesma conta do follow-up. Gate Enterprise:
  // tempo de aceite pela cascata Categoria→Tenant→Rede.
  private async restanteOfertaSeg(corrida: Corrida, motoristaId: string): Promise<{ restanteSeg: number; decorridoOfertaSeg: number; tempoAceiteSeg: number } | null> {
    const cfg = await this.dispatchService.resolveEffectiveDispatchConfig(corrida.tenantId, corrida.categoriaId ?? null);
    const tempo = await this.tempoDoDespacho(corrida.id);
    if (!tempo) return null;
    const inicioEpoch = tempo.agoraEpoch - tempo.decorridoSeg;
    const restanteSeg = segundosRestantesOferta({
      ofertas: corrida.ofertasEnviadasEm, motoristaId, agoraEpoch: tempo.agoraEpoch, inicioEpoch,
      tempoAceiteSeg: cfg.tempoAceiteSeg, janelaSeg: janelaBuscaSeg(cfg),
    });
    const enviada = corrida.ofertasEnviadasEm?.[motoristaId];
    const decorridoOfertaSeg = typeof enviada === 'number' ? tempo.agoraEpoch - enviada : tempo.decorridoSeg;
    return { restanteSeg, decorridoOfertaSeg, tempoAceiteSeg: cfg.tempoAceiteSeg };
  }

  // F4-04 — a corrida já está com ESTE motorista (aceite anterior dele).
  private jaAceitaPor(corrida: Pick<Corrida, 'status' | 'motoristaId'>, motoristaId: string): boolean {
    return !!motoristaId && corrida.motoristaId === motoristaId && OCUPADO_STATUSES.includes(corrida.status);
  }

  // BR-CORRIDA-EXP-001/002/003 — achado real da auditoria operacional: a
  // janela de expiração (tempoPadraoAceiteSeg, mesma configuração já usada
  // por getOfertaPendente pra esconder a oferta da tela do motorista) só era
  // reforçada na exibição — o backend continuava aceitando uma oferta bem
  // depois dela ter sumido da UI.
  async aceitar(
    id: string, motoristaId: string, veiculoId: string, lat?: number, lng?: number,
    requester?: RequestingUser & { sub?: string }, confirmarServicos?: boolean,
  ): Promise<Corrida> {
    const corridaAtual = await this.corridasRepository.findOne({ where: { id } });
    if (!corridaAtual) throw new NotFoundException('Corrida não encontrada');
    // P0-06 / RN-050 — nunca aceitar corrida com cartão/carteira sem pagamento garantido.
    this.assertPagamentoGarantido(corridaAtual);

    // Missão Enterprise Gold (achado C2 — Regras Operacionais,
    // `exigirConfirmacaoMotorista`) — a confirmação acontece NO PRÓPRIO
    // aceite (mesma semântica da tela: "o motorista deve confirmar o
    // serviço ao aceitar a corrida"), nunca depois — sem isso, aceitar()
    // rejeita com 400 antes de reservar o motorista pra esta corrida.
    if ((corridaAtual.serviceOptionIds ?? []).length > 0) {
      const anexados = await this.customServicesRepository.find({
        where: { id: In(corridaAtual.serviceOptionIds as string[]), tenantId: corridaAtual.tenantId },
      });
      const exigeConfirmacao = anexados.some((s) => servicoExigeConfirmacaoMotorista(s));
      if (exigeConfirmacao && confirmarServicos !== true) {
        throw new BadRequestException('Esta corrida tem um serviço que exige confirmação do motorista — envie confirmarServicos: true para aceitar.');
      }
    }

    // Hardening M-03 (CRÍTICO): a identidade do motorista vem do JWT, nunca do
    // corpo. Antes, um DRIVER aceitava a corrida atribuindo-a a OUTRO
    // motoristaId, com veiculoId inexistente (confirmado ao vivo).
    if (requester && !MASTER_ROLES.includes(requester.role)) {
      if (!requester.sub) throw new ForbiddenException('Sessão inválida');
      const motoristaJwt = await this.resolveMotoristaPeloUsuario(requester.sub);
      motoristaId = motoristaJwt.id; // ignora dto.motoristaId
      if (motoristaJwt.status !== MotoristaSatus.ATIVO) {
        throw new ForbiddenException('Seu cadastro precisa estar ATIVO para aceitar corridas');
      }
      if (motoristaJwt.tenantId !== corridaAtual.tenantId) {
        throw new ForbiddenException('Corrida de outra operação');
      }
      // F4-04 — aceite idempotente: o retry do MESMO motorista (rede caiu
      // depois do commit, toque duplo) recebe sucesso com a corrida, não 400.
      if (this.jaAceitaPor(corridaAtual, motoristaId)) return this.findOne(id);
      // Só quem foi convocado pode aceitar (quando há lista de convocação).
      const convocados = corridaAtual.motoristasConvocados ?? [];
      if (convocados.length > 0 && !convocados.includes(motoristaId)) {
        throw new ForbiddenException('Você não foi convocado para esta corrida');
      }
      // AN-58 — quem recusou ou desistiu desta corrida (RN-056: vai para
      // motoristas_recusaram no redespacho) não a pega de volta. Logo depois
      // da desistência a lista de convocados ainda está vazia (o redespacho
      // roda em seguida) e o mesmo motorista conseguia aceitar de novo.
      if ((corridaAtual.motoristasRecusaram ?? []).includes(motoristaId)) {
        throw new ConflictException({ code: 'OFFER_DECLINED', message: 'Você recusou ou desistiu desta corrida — ela foi repassada a outro motorista.' });
      }
    }

    // 3ª passada (red-team): a validação de integridade motorista×veículo×tenant
    // roda pra TODOS os caminhos, inclusive Matriz (MASTER/SUPER agindo pela
    // operação). Antes, o bloco inteiro ficava atrás do gate `!MASTER_ROLES` —
    // um operador Matriz atribuía por engano um motorista/veículo de outro
    // tenant, inativo ou inexistente, gerando corrida inconsistente com
    // impacto no fechamento financeiro. O DRIVER já teve o motoristaId
    // resolvido do JWT acima; a Matriz usa os ids do corpo, aqui validados.
    if (this.jaAceitaPor(corridaAtual, motoristaId)) return this.findOne(id);

    if (requester) {
      const motorista = await this.motoristasRepository.findOne({ where: { id: motoristaId } });
      if (!motorista) throw new NotFoundException('Motorista não encontrado');
      if (motorista.tenantId !== corridaAtual.tenantId) {
        throw new ForbiddenException('Motorista não pertence à operação desta corrida');
      }
      if (motorista.status !== MotoristaSatus.ATIVO) {
        throw new BadRequestException('Motorista não está ativo nesta operação');
      }
      const veiculo = await this.veiculosRepository.findOne({ where: { id: veiculoId } });
      if (!veiculo || veiculo.motoristaId !== motoristaId) {
        throw new ForbiddenException('Veículo inválido para este motorista');
      }
      if (veiculo.tenantId !== corridaAtual.tenantId || veiculo.status !== VeiculoStatus.ATIVO) {
        throw new BadRequestException('Veículo não está ativo nesta operação');
      }
    }

    // P0-08 / RN-053 — vale o timer da oferta DESTE motorista (e o fim da
    // janela da busca), não mais o tempo desde a criação da corrida.
    const oferta = await this.restanteOfertaSeg(corridaAtual, motoristaId);
    if (oferta && (oferta.restanteSeg < 0 || (corridaAtual.motoristasExpiraram ?? []).includes(motoristaId))) {
      const { decorridoOfertaSeg: elapsed, tempoAceiteSeg } = oferta;
      // BR-CORRIDA-EXP-004 — não altera status/motorista/fila, só rejeita.
      // BR-CORRIDA-EXP-005 — auditoria da tentativa fora da janela.
      void this.rideEventsService.registrar({
        rideId: id,
        tenantId: corridaAtual.tenantId,
        event: 'OFFER_EXPIRED_ACCEPT_ATTEMPT',
        metadata: { motoristaId, elapsedSeconds: elapsed, tempoAceiteSeg, attemptedAt: new Date().toISOString() },
      });
      throw new ConflictException({ code: 'OFFER_EXPIRED', message: 'Esta oferta de corrida expirou.' });
    }

    // RN-054 — motorista ocupado (já em outra corrida de OCUPADO_STATUSES) não
    // aceita. A checagem e o UPDATE condicional rodam na mesma transação sob
    // um advisory lock POR MOTORISTA: dois aceites simultâneos do mesmo
    // motorista em corridas diferentes se serializam e o segundo enxerga o
    // primeiro já gravado (sem o lock, os dois passariam pela checagem).
    // EST-02 — o aceite só parte de BUSCANDO_MOTORISTA: SOLICITADA (pré-
    // despacho, aprovação operacional pendente) não pula direto para aceito.
    const result = await this.corridasRepository.manager.transaction(async (manager) => {
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`aceite-motorista:${motoristaId}`]);
      const repo = manager.getRepository(Corrida);
      const emOutra = await repo.findOne({ where: { motoristaId, status: In(OCUPADO_STATUSES), id: Not(id) }, select: { id: true } });
      if (emOutra) return { ocupado: true, affected: 0 };
      const upd = await repo.update(
        { id, status: CorridaStatus.BUSCANDO_MOTORISTA } as any,
        {
          status: CorridaStatus.MOTORISTA_ACEITO, motoristaId, veiculoId, aceitoAt: new Date(),
          // Card 02 — posição real do motorista no momento do aceite, quando o
          // app já teve permissão de localização (best-effort: nunca bloqueia
          // o aceite por falta dela).
          aceitoLat: lat ?? null,
          aceitoLng: lng ?? null,
          confirmacaoMotoristaPendente: false,
        },
      );
      return { ocupado: false, affected: upd.affected ?? 0 };
    });

    if (result.ocupado) {
      throw new ConflictException({ code: 'DRIVER_BUSY', message: 'Você já está em outra corrida — finalize-a antes de aceitar uma nova.' });
    }
    if (!result.affected) {
      const corrida = await this.corridasRepository.findOne({ where: { id } });
      if (!corrida) throw new NotFoundException('Corrida não encontrada');
      // F4-04 — a corrida foi aceita por ESTE motorista no meio (retry
      // concorrente): sucesso idempotente, sem repetir os efeitos colaterais.
      if (this.jaAceitaPor(corrida, motoristaId)) return this.findOne(id);
      throw new BadRequestException('Corrida não pode ser aceita no status atual — outro motorista já aceitou ou ela não está mais disponível');
    }
    const corrida = await this.findOne(id);
    this.eventsGateway.broadcastToRide(id, 'ride.accepted', { corridaId: id, motoristaId, veiculoId });
    void this.rideEventsService.registrar({
      rideId: id, tenantId: corrida.tenantId, event: 'RIDE_ACCEPTED',
      latitude: lat ?? null, longitude: lng ?? null, metadata: { motoristaId, veiculoId },
    });
    void this.notificarPassageiroAceite(corrida, motoristaId).catch((err) =>
      this.logger.warn(`Notificação de aceite falhou (corrida ${id}): ${(err as Error).message}`),
    );
    // GATE FINAL (Zero Ressalvas) — avisarMotorista só pode disparar aqui: o
    // motorista não existe enquanto a corrida está SOLICITADA/BUSCANDO_MOTORISTA.
    if (corrida.avisarMotorista) {
      void this.motoristasRepository.findOne({ where: { id: motoristaId } })
        .then(async (motorista) => {
          if (!motorista?.userId) return;
          await this.notificationsService.create(
            motorista.userId, corrida.tenantId, 'Atenção — área de risco',
            'Esta corrida passa por uma região sinalizada como área de risco pela operação. Mantenha-se atento durante o trajeto.',
            undefined, corrida.id, 'risk_area_alert', 'TechDriver Segurança',
          );
          await this.corridasRepository.update(corrida.id, { alertaMotoristaEnviadoEm: new Date() });
        })
        .catch((err) => this.logger.warn(`Alerta de área de risco (motorista) falhou na corrida ${id}: ${(err as Error).message}`));
    }
    return corrida;
  }

  async iniciar(id: string, requester?: RequestingUser & { sub?: string }, pin?: string, codigoEmbarque?: string): Promise<Corrida> {
    const corrida = await this.findOne(id);
    // Hardening M-12: só o motorista atribuído (ou a Matriz) inicia a corrida.
    if (requester) await this.assertCorridaDoMotorista(corrida, requester, 'iniciar');
    if (corrida.status !== CorridaStatus.MOTORISTA_CHEGOU) {
      throw new BadRequestException('Corrida não pode ser iniciada no status atual');
    }
    // Missão Enterprise Gold (achado C2 — Regras Operacionais,
    // `exigirConfirmacaoPassageiro`) — "confirma antes do embarque": o
    // embarque É esta transição (MOTORISTA_CHEGOU→EM_ANDAMENTO). Sem a
    // confirmação real do passageiro (endpoint próprio), a viagem não inicia.
    if (corrida.confirmacaoPassageiroPendente) {
      throw new BadRequestException('Esta corrida tem um serviço que exige confirmação do passageiro antes do embarque — aguardando confirmação.');
    }
    // Gate Cercas Geográficas — Critério 6: `permitirInicioCorrida=false` numa
    // cerca ATIVA que cobre a ORIGEM e casa a categoria trava o início da viagem.
    await this.geofenceRulesService.assertPermitido(
      corrida.tenantId, corrida.categoriaId ?? null,
      geoPonto(corrida.origemLat, corrida.origemLng), 'permitirInicioCorrida',
    );
    // GATE FINAL (Zero Ressalvas) — Segurança & Risco, ressalva 01. Área de
    // risco com exigirPin/exigirCodigoEmbarque trava o início da viagem
    // (mesmo passo que cobre "embarque" e "início de viagem" neste fluxo,
    // ver CorridaStatus) até o valor certo ser confirmado — nunca revela
    // qual dos dois está errado (evita oráculo de força-bruta sobre um PIN
    // de 4 dígitos).
    if (corrida.exigePinEmbarque || corrida.exigeCodigoEmbarque) {
      if (!conferirEmbarque(corrida, pin, codigoEmbarque)) {
        void this.auditLogsService.log({
          tenantId: corrida.tenantId, userId: requester?.sub, action: 'SECURITY_AREA_RISCO_EMBARQUE_NEGADO',
          resource: 'security', resourceId: corrida.areaRiscoId ?? undefined, metadata: { corridaId: id },
        });
        await this.registrarErroDePin(corrida);
        throw new BadRequestException('Confirmação de embarque obrigatória (PIN/código) ausente ou incorreta para esta área de risco.');
      }
    }
    const iniciadoAt = new Date();
    // RN-058 — a taxa de espera fecha no embarque, calculada aqui com o
    // relógio do servidor (waiting_started_at → agora) e a regra da categoria.
    // Antes o motorista a digitava no card de finalização.
    const regra = await this.regraEspera(corrida);
    const espera = calcularTaxaEspera({
      waitingStartedAt: corrida.waitingStartedAt ?? null, embarqueAt: iniciadoAt,
      toleranciaMin: regra.toleranciaMin, valorPorMinuto: regra.valorPorMinuto, maxMinutos: regra.maxMinutos,
    });
    // C-05 (hardening): transição atômica — o banco arbitra, não o código.
    // Antes era read-check-write sem lock: N requisições concorrentes passavam
    // todas pela checagem de status e disparavam os efeitos colaterais N vezes.
    const claim = await this.corridasRepository.update(
      { id, status: CorridaStatus.MOTORISTA_CHEGOU },
      { status: CorridaStatus.EM_ANDAMENTO, iniciadoAt, taxaEspera: espera.valor > 0 ? espera.valor : null },
    );
    if (!claim.affected) {
      throw new ConflictException('Corrida não pode ser iniciada no status atual — outra requisição já a iniciou');
    }
    // Estado 06/07 — RIDE_STARTED marca o instante do embarque; RIDE_IN_PROGRESS
    // é disparado junto (a corrida entra em andamento no mesmo instante) —
    // atualizações de posição durante o trajeto continuam vindo do canal já
    // existente 'driver.location' (WebSocket, ver EventsGateway), não é
    // reemitido a cada ping pra não duplicar o mesmo dado em dois eventos.
    void this.rideEventsService.registrar({
      rideId: id, tenantId: corrida.tenantId, event: 'RIDE_STARTED',
      metadata: { esperaMinutosCobrados: espera.minutosCobrados, taxaEspera: espera.valor },
    });
    void this.rideEventsService.registrar({ rideId: id, tenantId: corrida.tenantId, event: 'RIDE_IN_PROGRESS' });
    void this.notificarPassageiroInicio(corrida).catch((err) =>
      this.logger.warn(`Notificação de início falhou (corrida ${id}): ${(err as Error).message}`),
    );
    return this.findOne(id);
  }

  // P0-20 — erro de PIN/código: incrementa o contador de forma atômica (o
  // banco soma, nunca read-modify-write) e, no limite, sorteia PIN/código
  // novos e zera o contador. O passageiro recebe `ride.pin_regenerated` (sem o
  // valor — ele relê pela própria rota) e a troca fica no rastro da corrida.
  private async registrarErroDePin(corrida: Corrida): Promise<void> {
    await this.corridasRepository.increment({ id: corrida.id }, 'pinTentativas', 1);
    const atual = await this.corridasRepository.findOne({ where: { id: corrida.id }, select: { id: true, pinTentativas: true } });
    if ((atual?.pinTentativas ?? 0) < PIN_MAX_TENTATIVAS) return;
    await this.corridasRepository.update(corrida.id, {
      pinTentativas: 0,
      pinEmbarque: corrida.exigePinEmbarque ? this.gerarPin() : corrida.pinEmbarque,
      codigoEmbarque: corrida.exigeCodigoEmbarque ? this.gerarCodigoEmbarque() : corrida.codigoEmbarque,
    });
    this.eventsGateway.broadcastToRide(corrida.id, 'ride.pin_regenerated', { corridaId: corrida.id });
    void this.rideEventsService.registrar({
      rideId: corrida.id, tenantId: corrida.tenantId, event: 'SECURITY_EVENT',
      metadata: { tipo: 'PIN_EMBARQUE_REGENERADO', tentativas: PIN_MAX_TENTATIVAS },
    }).catch(() => {});
  }

  // Dinâmica de paradas — sub-estado dentro de EM_ANDAMENTO (não um
  // CorridaStatus novo: um `EM_PARADA` quebraria LIFECYCLE_ORDER/
  // OCUPADO_STATUSES/o gate de status em TrackingService.detectarZonaDeDestino,
  // que só roda com status === EM_ANDAMENTO). `chegadaAt`/`concluidaAt` vivem
  // dentro de cada item do array `paradas`, mesmo espírito de
  // `waitingStartedAt` já ser um sub-estado de MOTORISTA_CHEGOU.
  private validarParadaIndex(corrida: Corrida, index: number): { endereco: string; lat: number; lng: number; chegadaAt?: string | null; concluidaAt?: string | null }[] {
    const paradas = corrida.paradas ?? [];
    if (index < 0 || index >= paradas.length) {
      throw new BadRequestException(`Parada ${index} não existe nesta corrida`);
    }
    for (let i = 0; i < index; i++) {
      if (!paradas[i].concluidaAt) {
        throw new BadRequestException(`Parada ${i} ainda não foi concluída — paradas devem ser visitadas em ordem`);
      }
    }
    return paradas;
  }

  async chegarNaParada(id: string, index: number, requester?: RequestingUser & { sub?: string }): Promise<Corrida> {
    const corrida = await this.findOne(id);
    // 2ª passada (verificação): estas rotas de sub-estado de parada não
    // recebiam @CurrentUser — qualquer DRIVER (de qualquer tenant) marcava
    // chegada/conclusão de parada em qualquer corrida por UUID. Mesma checagem
    // de posse já aplicada em iniciar/finalizar/cancelar/atualizarStatus.
    if (requester) await this.assertCorridaDoMotorista(corrida, requester, 'marcar parada d');
    if (corrida.status !== CorridaStatus.EM_ANDAMENTO) {
      throw new BadRequestException('Só é possível marcar chegada numa parada durante a corrida em andamento');
    }
    const paradas = this.validarParadaIndex(corrida, index);
    if (paradas[index].concluidaAt) throw new BadRequestException(`Parada ${index} já foi concluída`);
    if (paradas[index].chegadaAt) return corrida; // idempotente — já marcada

    paradas[index] = { ...paradas[index], chegadaAt: new Date().toISOString() };
    await this.corridasRepository.update(id, { paradas });
    void this.rideEventsService.registrar({
      rideId: id, tenantId: corrida.tenantId, event: 'STOP_ARRIVED', metadata: { paradaIndex: index },
    });
    return this.findOne(id);
  }

  async concluirParada(id: string, index: number, requester?: RequestingUser & { sub?: string }): Promise<Corrida> {
    const corrida = await this.findOne(id);
    if (requester) await this.assertCorridaDoMotorista(corrida, requester, 'concluir parada d');
    if (corrida.status !== CorridaStatus.EM_ANDAMENTO) {
      throw new BadRequestException('Só é possível concluir uma parada durante a corrida em andamento');
    }
    const paradas = this.validarParadaIndex(corrida, index);
    if (!paradas[index].chegadaAt) throw new BadRequestException(`É preciso marcar chegada na parada ${index} antes de concluí-la`);
    if (paradas[index].concluidaAt) return corrida; // idempotente — já concluída

    paradas[index] = { ...paradas[index], concluidaAt: new Date().toISOString() };
    await this.corridasRepository.update(id, { paradas });
    void this.rideEventsService.registrar({
      rideId: id, tenantId: corrida.tenantId, event: 'STOP_COMPLETED', metadata: { paradaIndex: index },
    });
    return this.findOne(id);
  }

  // P0-10 / T-05 — distância e duração do fechamento MEDIDAS no servidor
  // (regras em fechamento/medicao-trajeto.ts). O que o app manda não entra
  // mais no preço — só fica no rastro para conferência. Substitui o TD-A09
  // (que só capava o número do app contra a linha reta).
  private async medirTrajetoFechamento(
    corrida: Corrida, ate: Date, planejadaKm: number | null,
  ): Promise<{ distanciaKm: number; duracaoMinutos: number; fonte: FonteDistanciaFechamento; limitada: boolean; trilha: ResultadoTrilha }> {
    const pontosPlanejados: Array<{ lat: number; lng: number }> = [];
    const push = (lat: unknown, lng: unknown) => {
      const la = Number(lat); const ln = Number(lng);
      if (lat != null && lng != null && Number.isFinite(la) && Number.isFinite(ln) && (la !== 0 || ln !== 0)) pontosPlanejados.push({ lat: la, lng: ln });
    };
    push(corrida.origemLat, corrida.origemLng);
    for (const p of corrida.paradas ?? []) push(p.lat, p.lng);
    push(corrida.destinoLat, corrida.destinoLng);

    // Duração: relógio do servidor, do início da viagem até agora.
    const inicio = corrida.iniciadoAt ? new Date(corrida.iniciadoAt).getTime() : NaN;
    const duracaoMedida = Number.isFinite(inicio) ? Math.max(0, (ate.getTime() - inicio) / 60_000) : 0;
    const duracaoMinutos = Math.round(Math.min(duracaoMedida, TETO_DURACAO_MIN));

    // Trilha de GPS da viagem: só pings do motorista ATRIBUÍDO, com o ride_id
    // desta corrida, desde o início (TrackingService já resolve o motorista
    // pelo JWT — um aparelho não grava ping em corrida alheia).
    let pontosTrilha: PontoTrilha[] = [];
    if (corrida.motoristaId && Number.isFinite(inicio)) {
      const linhas: Array<{ lat: number; lng: number; em: Date }> = await this.corridasRepository.manager.query(
        `SELECT latitude AS lat, longitude AS lng, recorded_at AS em FROM tracking_locations
          WHERE ride_id = $1 AND tenant_id = $2 AND driver_id = $3 AND recorded_at >= $4 AND recorded_at <= $5
          ORDER BY recorded_at ASC LIMIT 20000`,
        [corrida.id, corrida.tenantId, corrida.motoristaId, new Date(inicio - 60_000), ate],
      ).catch(() => []);
      pontosTrilha = (Array.isArray(linhas) ? linhas : []).map((l) => ({ lat: Number(l.lat), lng: Number(l.lng), em: new Date(l.em) }));
    }
    const trilha = distanciaDaTrilha(pontosTrilha);

    // Rota planejada (cotação, senão Routes/linha reta): fallback e teto.
    let planejada = planejadaKm != null && planejadaKm > 0 ? planejadaKm : 0;
    let fontePlanejada: FonteDistanciaFechamento = 'ROTA_REAL';
    const precisaRota = !trilhaUtilizavel(trilha, duracaoMinutos) || !(planejada > 0);
    if (precisaRota && pontosPlanejados.length >= 2) {
      const rota = this.rotaEstimativa ? await this.rotaEstimativa.calcular(corrida.tenantId, pontosPlanejados) : estimativaLinhaReta(pontosPlanejados);
      fontePlanejada = rota.fonteRota;
      if (!(planejada > 0)) planejada = rota.distanciaKm;
      else if (!trilhaUtilizavel(trilha, duracaoMinutos)) planejada = rota.distanciaKm;
    }

    if (trilhaUtilizavel(trilha, duracaoMinutos)) {
      const teto = tetoDistanciaKm(planejada);
      const distanciaKm = +Math.min(trilha.distanciaKm, teto).toFixed(2);
      return { distanciaKm, duracaoMinutos, fonte: 'TRILHA_GPS', limitada: distanciaKm < trilha.distanciaKm, trilha };
    }
    return { distanciaKm: +Math.min(planejada, TETO_ABSOLUTO_KM).toFixed(2), duracaoMinutos, fonte: fontePlanejada, limitada: false, trilha };
  }

  async finalizar(
    id: string, distanciaKm: number, duracaoMinutos: number, valorInformado: number,
    pedagios = 0, taxaEspera = 0, requester?: RequestingUser & { sub?: string },
  ): Promise<Corrida> {
    const corrida = await this.findOne(id);
    // F6-01 — retry de um finalizar() que já fechou (rede caiu na resposta,
    // toque duplo): 409 com código próprio, que o app trata como SUCESSO e
    // reabre o resumo (GET /corridas/:id/resumo-motorista).
    if (corrida.status === CorridaStatus.FINALIZADA) {
      throw new ConflictException({ code: CORRIDA_JA_FINALIZADA, message: 'Esta corrida já foi finalizada.', corridaId: id });
    }
    if (corrida.status !== CorridaStatus.EM_ANDAMENTO) {
      throw new BadRequestException('Corrida não pode ser finalizada no status atual');
    }
    // M-04: só o motorista atribuído (ou a Matriz) finaliza a corrida. Antes,
    // sem @CurrentUser, qualquer DRIVER finalizava qualquer corrida EM_ANDAMENTO.
    if (requester) await this.assertCorridaDoMotorista(corrida, requester, 'finalizar');

    // Não deixa finalizar pulando parada — todas precisam estar concluídas
    // (mesmo raciocínio de ordem sequencial de chegarNaParada/concluirParada acima).
    if (corrida.paradas?.some((p) => !p.concluidaAt)) {
      throw new BadRequestException('Todas as paradas precisam ser concluídas antes de finalizar a corrida');
    }

    // Gate Cercas Geográficas — Critério 6: `permitirFinalizacaoCorrida=false`
    // numa cerca ATIVA que cobre o DESTINO e casa a categoria trava a
    // finalização (ex.: zona onde não se pode desembarcar/encerrar corrida).
    await this.geofenceRulesService.assertPermitido(
      corrida.tenantId, corrida.categoriaId ?? null,
      geoPonto(corrida.destinoLat, corrida.destinoLng), 'permitirFinalizacaoCorrida',
    );

    // P0-09 / RN-063 — daqui até a transação do fechamento (abaixo) é só
    // CÁLCULO (leituras): nada é gravado antes da trava FINALIZADA, que agora
    // nasce na MESMA transação dos valores, do uso do cupom, do outbox de
    // liquidação e dos contadores. Antes a trava (C-05) era um UPDATE solto
    // antes do cálculo: um erro no meio (motor de tarifa, cupom, banco)
    // deixava a corrida FINALIZADA sem valor, sem repasse e sem outbox.

    const finalizadoAtBase = new Date();

    // P0-10 / T-05 / RN-042 (fechamento) — distância e duração MEDIDAS no
    // servidor (trilha de GPS da viagem; sem trilha, a rota real; duração pelo
    // relógio do servidor). `distanciaKm`/`duracaoMinutos` do app só vão para
    // o rastro (conferência) — antes eram a estimativa do aceite e
    // alimentavam o preço e o repasse.
    const cotacao = this.cotacoes ? await this.cotacoes.daCorrida(corrida.cotacaoId, corrida.tenantId) : null;
    const medicao = await this.medirTrajetoFechamento(corrida, finalizadoAtBase, cotacao ? Number(cotacao.distanciaKm) : null);
    if (medicao.limitada) {
      this.logger.warn(`Corrida ${id}: trilha de GPS (${medicao.trilha.distanciaKm} km) acima do plausível para a rota — limitada a ${medicao.distanciaKm} km.`);
      void this.rideEventsService.registrar({
        rideId: id, tenantId: corrida.tenantId, event: 'SECURITY_EVENT',
        metadata: {
          tipo: 'FECHAMENTO_DISTANCIA_LIMITADA', por: requester?.sub ?? null, papel: requester?.role ?? null,
          distanciaTrilha: medicao.trilha.distanciaKm, distanciaAplicada: medicao.distanciaKm,
        },
      }).catch(() => {});
    }

    // Relação cotado × final (fechamento/valor-final.ts): dentro da tolerância
    // vale o preço travado (distância/tempo/tarifa base da cotação); fora
    // dela, o medido — sempre com a dinâmica da cotação.
    const criterio: CriterioValorFinal = !cotacao
      ? 'SEM_COTACAO'
      : trajetoDentroDaCotacao(cotacao, medicao) ? 'COTACAO' : 'TRAJETO_REAL';
    const kmPreco = criterio === 'COTACAO' ? Number(cotacao!.distanciaKm) : medicao.distanciaKm;
    const minPreco = criterio === 'COTACAO' ? Number(cotacao!.tempoMin) : medicao.duracaoMinutos;
    const distanciaInformadaApp = distanciaKm;
    const duracaoInformadaApp = duracaoMinutos;
    distanciaKm = medicao.distanciaKm;
    duracaoMinutos = medicao.duracaoMinutos;

    // CAT-01/CAT-04: os Serviços Personalizados solicitados são recalculados
    // no servidor pelo mesmo motor da estimativa (compatibilidade REAL com a
    // categoria, nunca o agrupamento visual) e entram no valor final. Não
    // sofrem o multiplicador dinâmico (são preço fixo do adicional).
    const categoriaFinal = corrida.categoriaId
      ? await this.serviceCategoriesRepository.findOne({ where: { id: corrida.categoriaId } })
      : null;
    // Achado 8 — UM cálculo de tarifa: `computeFare` resolve tarifa base,
    // cerca e serviços. A dinâmica do instante do fim NÃO vale quando há
    // cotação (P0-10: a da cotação está travada); sem cotação, vale a do
    // instante da solicitação.
    const fare = await this.pricingEngine.computeFare({
      tenantId: corrida.tenantId,
      distanceKm: kmPreco,
      timeMin: minPreco,
      category: categoriaFinal,
      serviceOptionIds: corrida.serviceOptionIds,
      at: corrida.createdAt ? new Date(corrida.createdAt) : finalizadoAtBase,
      origem: corrida.origemLat != null && corrida.origemLng != null ? { lat: Number(corrida.origemLat), lng: Number(corrida.origemLng) } : null,
      destino: corrida.destinoLat != null && corrida.destinoLng != null ? { lat: Number(corrida.destinoLat), lng: Number(corrida.destinoLng) } : null,
    });
    const dinamica = cotacao ? dinamicaDaCotacao(cotacao) : { percentual: fare.acrescimoPercentual, fixo: fare.acrescimoFixo };
    const acrescimoPercentual = dinamica.percentual;
    const acrescimoFixo = dinamica.fixo;
    // Multiplicador em 4 casas (coluna numeric(6,4)); componente FIXO soma por fora.
    const multiplicador = +(1 + acrescimoPercentual / 100).toFixed(4);

    // M-04 (CRÍTICO): a tarifa base é SEMPRE calculada pelo servidor —
    // PricingRule do tenant (RN-MON-002) OU a precificação da categoria
    // (baseFare/pricePerKm/minimumFare, do Franqueado). `valorInformado` que
    // o app manda NUNCA entra no cálculo financeiro nem no repasse — só é
    // registrado pra conferência. Antes: sem PricingRule, o motorista mandava
    // valorTotal=999999 e recebia o repasse correspondente. P0-10: dentro da
    // tolerância da cotação, a tarifa base é a travada nela.
    const valorBase = criterio === 'COTACAO' ? Number(cotacao!.tarifaBase) : fare.tarifaBase;
    const totalServicos = +fare.servicosSolicitados
      .reduce((a, s) => a + calcularValorServicoPersonalizado(s, { tarifaBase: valorBase, distanceKm: kmPreco, timeMin: minPreco }), 0)
      .toFixed(2);
    const semTarifaConfigurada = !(valorBase > 0);
    if (semTarifaConfigurada) {
      this.logger.warn(`Corrida ${id} finalizada sem tarifa configurada (sem PricingRule e sem categoria precificada) — valor 0, repasse 0. valorInformado=${valorInformado}`);
    }

    // Estado 09 — pedágio e taxa de espera somam-se por fora do multiplicador
    // dinâmico. Nenhum dos dois vem mais "digitado e aceito" do app:
    // RN-058 — a espera é a fechada pelo servidor no embarque (iniciar(), regra
    // da categoria: tolerância, valor/min e teto) — a mesma que o passageiro
    // viu no contador; o valor que um app antigo mande é só rastro em log.
    // F6-02 — o pedágio declarado é validado contra o teto da franquia.
    const TAXA_ESPERA_MAX = 200;
    const taxaEsperaSegura = Math.min(Math.max(0, Number(corrida.taxaEspera) || 0), TAXA_ESPERA_MAX);
    if (Number(taxaEspera) > 0 && Number(taxaEspera) !== taxaEsperaSegura) {
      this.logger.warn(`Corrida ${id}: taxa de espera informada pelo app (${taxaEspera}) ignorada — vale a do servidor (${taxaEsperaSegura}).`);
    }
    const config = await this.getConfiguracoesCorridas(corrida.tenantId);
    const pedagio = pedagioValidado(pedagios, config.pedagioMaximoPorCorrida);
    const pedagiosSeguro = pedagio.valor;
    if (pedagio.limitado) {
      this.logger.warn(`Corrida ${id}: pedágio declarado (${pedagios}) fora do teto da franquia — aplicado ${pedagiosSeguro}.`);
      void this.rideEventsService.registrar({
        rideId: id, tenantId: corrida.tenantId, event: 'SECURITY_EVENT',
        metadata: { tipo: 'FECHAMENTO_PEDAGIO_LIMITADO', declarado: Number(pedagios), aplicado: pedagiosSeguro, teto: config.pedagioMaximoPorCorrida },
      }).catch(() => {});
    }
    // Base sobre a qual o cupom incide (tarifa + dinâmica% + dinâmica-FIXO +
    // serviços) — pedágio/taxa de espera são repasses, ficam de fora do
    // desconto (mesmo critério já aplicado em estimarCorrida()). O componente
    // FIXO da tarifa dinâmica (Achado 6) soma por fora do multiplicador,
    // exatamente como `CategoryPricingEngine` monta `taxasAdicionais`.
    const valorSubtotal = +((valorBase * multiplicador) + acrescimoFixo + totalServicos).toFixed(2);
    const valorFinalBruto = +(valorSubtotal + pedagiosSeguro + taxaEsperaSegura).toFixed(2);

    // RN-MON-001/002: divisão dinâmica pela MODALIDADE que o motorista escolheu
    // no cadastro (motorista.billingPlanId) — Assinatura/Diária retêm 100% pro
    // motorista, Comissão/Híbrido aplicam o percentual. Cai pro plano principal
    // do tenant se o motorista não tiver plano próprio. Sobre o valor CHEIO
    // (sem desconto de cupom, ver abaixo) — o repasse do motorista nunca é
    // afetado por uma promoção comercial.
    //
    // Gate de Correção (Achado 3) — antes, `totalServicos` entrava misturado
    // em `valorFinalBruto` e era comissionado por inteiro pelo plano de
    // cobrança GERAL do motorista: a Distribuição Financeira (Motorista%/
    // Franquia% configurada POR SERVIÇO, tela do módulo Serviços
    // Personalizados) nunca surtia efeito real — provado ao vivo na
    // auditoria adversarial (Etapa A). Agora a comissão geral incide só
    // sobre o valor da corrida SEM os serviços personalizados; cada serviço
    // gera seu próprio corte Motorista/Franquia (nunca Matriz — regra de
    // negócio absoluta, aplicada incondicionalmente abaixo independente do
    // que estiver gravado em `config.distribuicao.matriz`).
    const valorCorridaSemServicos = +(valorFinalBruto - totalServicos).toFixed(2);
    // RN-065 — Diária/Assinatura só dão 100% ao motorista com o pagamento EM
    // DIA (diária paga na data do início da viagem; assinatura ativa e sem
    // parcela atrasada). Fora disso, e sem plano, vale o percentual da
    // franquia na Regra Operacional (D1: a Matriz não entra — padrão 80/20).
    const regraOperacional = await this.operationalRulesService.resolve(corrida.tenantId, corrida.categoriaId ?? undefined);
    const modalidade = await this.billingPlansService.calcularComissaoNoFechamento({
      tenantId: corrida.tenantId, driverId: corrida.motoristaId, valor: valorCorridaSemServicos,
      referencia: corrida.iniciadoAt ? new Date(corrida.iniciadoAt) : finalizadoAtBase,
      percentualSemPlanoEmDia: Number(regraOperacional.percentualFranquia),
    });
    let comissaoBrutaCorrida = modalidade.comissaoPlataforma;
    let valorMotoristaCorrida = modalidade.valorMotorista;
    let percentualComissaoAplicado = Number(modalidade.rateApplied);
    // Progressão de motoristas — benefício do nível de fidelidade: desconto
    // em pontos percentuais na comissão desta corrida (só com os benefícios
    // ativos; nunca abaixo de 0%). Configurado pela franquia em "Níveis e
    // benefícios"; padrão da rede = 0 (sem desconto).
    if (this.progressao && percentualComissaoAplicado > 0 && comissaoBrutaCorrida > 0) {
      const nivel = await this.progressao.descontoComissao(corrida.tenantId, corrida.motoristaId).catch(() => ({ descontoPp: 0, nivel: null }));
      if (nivel.descontoPp > 0) {
        const r = aplicarDescontoComissao(valorCorridaSemServicos, percentualComissaoAplicado, nivel.descontoPp);
        comissaoBrutaCorrida = r.comissao;
        valorMotoristaCorrida = r.valorMotorista;
        void this.rideEventsService.registrar({
          rideId: id, tenantId: corrida.tenantId, event: 'COMMISSION_LEVEL_DISCOUNT',
          metadata: { nivel: nivel.nivel, descontoPp: nivel.descontoPp, percentualOriginal: percentualComissaoAplicado, percentualAplicado: r.percentual },
        }).catch(() => {});
        percentualComissaoAplicado = r.percentual;
      }
    }
    if (!modalidade.emDia) {
      void this.rideEventsService.registrar({
        rideId: id, tenantId: corrida.tenantId, event: 'SECURITY_EVENT',
        metadata: { tipo: 'COMISSAO_SEM_PLANO_EM_DIA', motivo: modalidade.motivo, percentualAplicado: modalidade.rateApplied },
      }).catch(() => {});
    }

    let valorMotoristaServicos = 0;
    let valorFranquiaServicos = 0;
    const splitsServicosPersonalizados: {
      servicoId: string; nome: string; valor: number; motoristaPct: number; franquiaPct: number; valorMotorista: number; valorFranquia: number;
    }[] = [];
    for (const servico of fare.servicosSolicitados) {
      const valorServico = calcularValorServicoPersonalizado(servico, { tarifaBase: valorBase, distanceKm: kmPreco, timeMin: minPreco });
      if (!(valorServico > 0)) continue;
      const dist = (servico.config?.distribuicao ?? {}) as { motorista?: number; franquia?: number; herdarSplitPadrao?: boolean };
      const herdar = dist.herdarSplitPadrao !== false; // default true — mesmo default do frontend (servicoVazio())
      let motoristaPct: number;
      let franquiaPct: number;
      if (herdar) {
        ({ motoristaPct, franquiaPct } = await this.billingPlansService.resolveSplitHerdadoServico(corrida.tenantId, corrida.motoristaId));
      } else {
        // Split manual configurado na tela — nunca lê `dist.matriz`. Se
        // motorista+franquia não somarem 100 (dado legado), normaliza
        // proporcionalmente; a Matriz continua recebendo 0 desse valor.
        const m = Math.min(Math.max(Number(dist.motorista) || 0, 0), 100);
        const f = Math.min(Math.max(Number(dist.franquia) || 0, 0), 100);
        const soma = m + f;
        motoristaPct = soma > 0 ? +((m / soma) * 100).toFixed(4) : 100;
        franquiaPct = soma > 0 ? +((f / soma) * 100).toFixed(4) : 0;
      }
      const valorMotoristaServico = +((valorServico * motoristaPct) / 100).toFixed(2);
      const valorFranquiaServico = +(valorServico - valorMotoristaServico).toFixed(2);
      valorMotoristaServicos = +(valorMotoristaServicos + valorMotoristaServico).toFixed(2);
      valorFranquiaServicos = +(valorFranquiaServicos + valorFranquiaServico).toFixed(2);
      splitsServicosPersonalizados.push({
        servicoId: servico.id, nome: servico.nome, valor: valorServico,
        motoristaPct, franquiaPct, valorMotorista: valorMotoristaServico, valorFranquia: valorFranquiaServico,
      });
    }

    const comissaoBruta = comissaoBrutaCorrida; // cupom (abaixo) desconta só da comissão da corrida-base
    const valorMotorista = +(valorMotoristaCorrida + valorMotoristaServicos).toFixed(2);

    // Cupom (fecha o ciclo funcional — auditoria de certificação 100%
    // produção): consumo atômico e DEFINITIVO acontece só aqui, no
    // fechamento — nunca na criação (a corrida podia ser cancelada antes, e
    // um uso consumido não se devolve). Regra de negócio: o desconto é
    // absorvido pela COMISSÃO DA PLATAFORMA (franquia+matriz), nunca pelo
    // motorista — mesma proteção que MarketingService.
    // aplicarCashbackSeElegivel já dá ao motorista pro cashback (custo de
    // marketing nunca sai do bolso de quem dirigiu). O desconto é sempre
    // capado na própria comissão: nunca deixa o repasse ao motorista
    // negativo nem "cria dinheiro" — o que o passageiro paga (valorFinal
    // abaixo) é SEMPRE = valorMotorista + comissaoPlataforma (já líquida).
    // P0-09: a revalidação (leitura) acontece aqui; o CONSUMO do cupom vai
    // para dentro da transação do fechamento.
    const revalidacaoCupom = corrida.cupomId
      ? await this.cuponsService.validarParaCorrida({
        codigo: corrida.cupomCodigo ?? '', tenantId: corrida.tenantId, categoriaId: corrida.categoriaId ?? null,
        passageiroId: corrida.passageiroId, valorCorrida: valorSubtotal,
      })
      : null;
    if (revalidacaoCupom && !(revalidacaoCupom.valido && revalidacaoCupom.cupom && revalidacaoCupom.desconto > 0)) {
      this.logger.warn(`Corrida ${id}: cupom ${corrida.cupomCodigo} não é mais válido no fechamento (${revalidacaoCupom.mensagem}) — finalizada sem desconto.`);
    }

    const finalizadoAt = finalizadoAtBase;
    // P0-09 / RN-063 — fechamento atômico. Uma transação só: (1) trava
    // FINALIZADA com UPDATE condicional (status = EM_ANDAMENTO) — a linha fica
    // presa até o commit, então um finalizar() concorrente espera e, depois,
    // não acha mais EM_ANDAMENTO (409, C-05); (2) consumo do cupom; (3) valores
    // finais; (4) evento de liquidação no outbox (achado L — se o processo
    // cair logo depois do commit, a reconciliação do SettlementOutboxWorker
    // liquida); (5) contadores de corridas do passageiro/motorista. Qualquer
    // erro desfaz tudo e a corrida continua EM_ANDAMENTO, pronta para o
    // motorista tentar de novo — nunca mais FINALIZADA sem valor nem repasse.
    let outboxId: string | null = null;
    let comissaoPlataforma = comissaoBruta;
    let descontoAplicado = 0;
    let cupomNaoAplicado: string | null = null;
    await this.corridasRepository.manager.transaction(async (manager) => {
      const corridasTx = manager.getRepository(Corrida);
      const claim = await corridasTx.update(
        { id, status: CorridaStatus.EM_ANDAMENTO },
        { status: CorridaStatus.FINALIZADA, finalizadoAt: finalizadoAtBase },
      );
      if (!claim.affected) {
        throw new ConflictException({ code: CORRIDA_JA_FINALIZADA, message: 'Corrida não pode ser finalizada no status atual — outra requisição já a finalizou', corridaId: id });
      }

      if (revalidacaoCupom?.valido && revalidacaoCupom.cupom && revalidacaoCupom.desconto > 0) {
        const consumo = await this.cuponsService.registrarUsoAtomico({
          cupomId: revalidacaoCupom.cupom.id, passageiroId: corrida.passageiroId, corridaId: corrida.id,
          tenantId: corrida.tenantId, valorDesconto: revalidacaoCupom.desconto,
        }, manager);
        if (consumo.aplicado) {
          descontoAplicado = Math.min(revalidacaoCupom.desconto, comissaoBruta);
          comissaoPlataforma = +(comissaoBruta - descontoAplicado).toFixed(2);
        } else {
          // Perdeu a corrida por limite (total ou por usuário) esgotado por
          // outra corrida concorrente entre create() e finalizar() — a
          // corrida finaliza normalmente, só sem o desconto. Nunca bloqueia
          // o fechamento por causa de um cupom.
          cupomNaoAplicado = consumo.motivo ?? 'não aplicado';
        }
      }
      const valorFinalTx = +(valorFinalBruto - descontoAplicado).toFixed(2);
      // Gate de Correção (Achado 3) — `comissaoPlataforma` é só a comissão da
      // CORRIDA-BASE (sem serviços); a coluna persistida e a reconciliação de
      // pagamento precisam da comissão TOTAL real, senão a conservação
      // (valorFinal = valorMotorista + comissaoPlataforma) quebra por
      // exatamente `valorFranquiaServicos`.
      const comissaoTotalTx = +(comissaoPlataforma + valorFranquiaServicos).toFixed(2);

      await corridasTx.update(id, {
        distanciaKm,
        duracaoMinutos,
        tarifaBase: valorBase,
        tarifaDinamicaMultiplicador: multiplicador,
        tarifaDinamicaValorFixo: acrescimoFixo,
        valorTotal: valorFinalTx,
        comissaoPlataforma: comissaoTotalTx,
        valorMotorista,
        descontoCupom: descontoAplicado || null,
        pedagios: pedagiosSeguro || null,
        taxaEspera: taxaEsperaSegura || null,
        fonteDistanciaFechamento: medicao.fonte,
        criterioValorFinal: criterio,
        // TELA-32 — percentual e modelo de cobrança aplicados (resumo do motorista).
        comissaoPercentual: percentualComissaoAplicado,
        modeloCobranca: modalidade.emDia ? String(modalidade.billingType) : `${modalidade.billingType}:${modalidade.motivo}`,
        // RN-064 — corrida em dinheiro aguarda a confirmação de recebimento.
        ...(corrida.pagamentoMetodo === PagamentoMetodo.DINHEIRO ? { dinheiroStatus: 'PENDENTE' as const } : {}),
      });
      if (corrida.motoristaId) {
        const outbox = await manager.getRepository(SettlementOutbox).save(manager.getRepository(SettlementOutbox).create({
          tenantId: corrida.tenantId,
          corridaId: id,
          payload: { comissaoPlataforma, valorMotorista, valorFranquiaServicos, splitsServicosPersonalizados },
          status: SettlementOutboxStatus.PENDENTE,
          proximaTentativaEm: new Date(),
        }));
        outboxId = outbox.id;
      }

      // RN: contadores de "corridas realizadas" e "última corrida" exibidos
      // nos módulos Motoristas/Passageiros — única transição que fecha uma
      // corrida de verdade (increment em SQL pra evitar race condition).
      const passageirosTx = manager.getRepository(Passageiro);
      await passageirosTx.increment({ id: corrida.passageiroId }, 'totalRides', 1);
      await passageirosTx.update(corrida.passageiroId, { lastRideAt: finalizadoAt });
      if (corrida.motoristaId) {
        const motoristasTx = manager.getRepository(Motorista);
        await motoristasTx.increment({ id: corrida.motoristaId }, 'totalRides', 1);
        await motoristasTx.update(corrida.motoristaId, { lastRideAt: finalizadoAt });
      }
    });
    if (cupomNaoAplicado) {
      this.logger.warn(`Corrida ${id}: cupom ${corrida.cupomCodigo} não pôde ser consumido no fechamento (${cupomNaoAplicado}) — finalizada sem desconto.`);
      void this.rideEventsService.registrar({
        rideId: id, tenantId: corrida.tenantId, event: 'SECURITY_EVENT',
        metadata: { tipo: 'CUPOM_NAO_APLICADO_NO_FECHAMENTO', cupomId: corrida.cupomId, cupomCodigo: corrida.cupomCodigo, motivo: cupomNaoAplicado },
      }).catch(() => {});
    }
    const valorFinal = +(valorFinalBruto - descontoAplicado).toFixed(2);
    const comissaoPlataformaTotal = +(comissaoPlataforma + valorFranquiaServicos).toFixed(2);
    const corridaFinalizada = await this.findOne(id);

    if (corrida.motoristaId) {
      const motorista = await this.motoristasRepository.findOne({ where: { id: corrida.motoristaId } });
      if (motorista) {
        void this.emailService.corridaFinalizada(
          motorista.email,
          motorista.name,
          valorMotorista,
          corrida.origemEndereco,
          corrida.destinoEndereco,
          finalizadoAt,
        );
      }
    }

    // P1-08 / RN-069: recibo detalhado por e-mail ao passageiro (antes só o
    // motorista recebia e-mail). Best-effort, nunca segura o fechamento.
    if (this.reciboCorridaService) void this.reciboCorridaService.enviarAoFinalizar(id);

    // Estado 09 — Repasses. `calculateCommission()` acima já resolve
    // motorista x "o resto" (comissaoPlataforma). OperationalRule é quem
    // decide como "o resto" se divide entre franquia e matriz (percentuais
    // cadastrados em Gestão Operacional, cascata tenant→categoria→global) —
    // as duas engines não competem: billing plan decide o corte do
    // motorista, operational rule decide o corte do que sobra. Best-effort:
    // uma falha na liquidação nunca desfaz a corrida já finalizada (mesma
    // filosofia já usada em create()/dispatch) — fica visível no log pra
    // reconciliação manual via Auditoria Operacional.
    if (corrida.motoristaId && outboxId) {
      void this.liquidarRepasses(corridaFinalizada, comissaoPlataforma, valorMotorista, valorFranquiaServicos, splitsServicosPersonalizados)
        .then(() => this.settlementOutboxRepository.update(outboxId as string, { status: SettlementOutboxStatus.PROCESSADO, processadoEm: new Date() }))
        .catch((err) => {
          // Best-effort no caminho rápido: não desfaz a corrida (mesma
          // filosofia já usada em create()/dispatch). O evento continua
          // PENDENTE no outbox — a reconciliação (SettlementOutboxWorkerService)
          // tenta de novo com backoff, não fica perdido pra sempre.
          this.logger.warn(`Liquidação de repasses falhou pra corrida ${id} (caminho rápido) — outbox cuidará da reconciliação: ${(err as Error).message}`);
        });
    }

    // F6-04 — a captura da Carteira (reserva da confirmação → valor final)
    // saiu daqui: roda dentro de liquidarRepasses, ou seja, no caminho rápido
    // E no worker do outbox (retry com recuo + DLQ), atômica e idempotente.

    // Reconciliação do registro de pagamento (Sprint de Hardening do Dashboard
    // — Etapa 3). Garante 1 linha em `payments` com o valor FINAL e status
    // APROVADO pra QUALQUER método (inclusive dinheiro/carteira, que nunca
    // geravam payment) — o Dashboard/Settlement/Royalties passam a bater com
    // corridas.valor_total. Best-effort: falha aqui não desfaz a corrida.
    // Etapa 2 — o fechamento também CAPTURA a pré-autorização do cartão
    // (CAP-04) e GERA o Pix pós-pago pelo valor final (P0-07 / D3): o
    // passageiro recebe o QR/copia-e-cola no app (WS + push).
    void this.paymentsService.reconcileForFinalizedRide({
      rideId: id, tenantId: corrida.tenantId, passengerId: corrida.passageiroId,
      driverId: corrida.motoristaId ?? null, metodo: corrida.pagamentoMetodo ?? null,
      valorTotal: valorFinal, valorMotorista, comissaoPlataforma: comissaoPlataformaTotal,
    }).then((pagamento) => {
      if (pagamento && pagamento.method === GatewayPaymentMethod.PIX && pagamento.status === GatewayPaymentStatus.PENDENTE && pagamento.pixPayload) {
        this.eventsGateway.broadcastToRide(id, 'ride.payment.updated', {
          corridaId: id, pagamentoStatus: pagamento.status, pixPayload: pagamento.pixPayload, pixQrCode: pagamento.pixQrCode, pixExpiraEm: pagamento.pixExpiraEm,
        });
        void this.notificarPassageiroPagamento({ ...corrida, valorTotal: valorFinal } as Corrida, 'PIX_GERADO');
      }
    }).catch((err) => this.logger.warn(`Reconciliação de pagamento falhou pra corrida ${id}: ${(err as Error).message}`));

    // Motor de Cashback (Carteira do Passageiro) — mesma filosofia best-effort
    // de liquidarRepasses/captura de carteira acima: uma falha aqui nunca
    // desfaz a corrida já finalizada, só fica visível no log.
    void this.marketingService.aplicarCashbackSeElegivel(corridaFinalizada, valorFinal).catch((err) =>
      this.logger.warn(`Cashback falhou pra corrida ${id}: ${(err as Error).message}`),
    );
    // Mesma filosofia best-effort acima — Missão Enterprise Gold (Marketing
    // & Promoções): os 3 motores abaixo eram cadastro puro sem execução real
    // até esta correção (Bônus Motorista, Fidelidade, Promoções Automáticas
    // com gatilho PRIMEIRA_CORRIDA).
    void this.marketingService.avaliarBonusMotoristaSeElegivel(corridaFinalizada).catch((err) =>
      this.logger.warn(`Bônus motorista falhou pra corrida ${id}: ${(err as Error).message}`),
    );
    void this.marketingService.avaliarFidelidadeSeElegivel(corridaFinalizada).catch((err) =>
      this.logger.warn(`Fidelidade falhou pra corrida ${id}: ${(err as Error).message}`),
    );
    void this.marketingService.avaliarAutoPromocoesRideTrigger(corridaFinalizada).catch((err) =>
      this.logger.warn(`Promoção automática falhou pra corrida ${id}: ${(err as Error).message}`),
    );

    void this.rideEventsService.registrar({
      rideId: id, tenantId: corrida.tenantId, event: 'RIDE_COMPLETED',
      // M-04: `valorInformado` (o que o app mandou) fica no rastro só pra
      // conferência — o servidor cobrou `valorFinal`, calculado sobre a
      // tarifa base do tenant/categoria, nunca sobre o valor do app.
      metadata: {
        valorTotal: valorFinal, valorMotorista, comissaoPlataforma: comissaoPlataformaTotal, distanciaKm, duracaoMinutos,
        valorInformado, valorBase, semTarifaConfigurada,
        // P0-10 / T-05 — o que o app reportou fica só para conferência; o
        // preço saiu da medição do servidor e do critério cotado × real.
        fonteDistancia: medicao.fonte, criterioValorFinal: criterio, valorCotado: corrida.valorCotado ?? null,
        distanciaTrilhaKm: medicao.trilha.distanciaKm, pontosTrilha: medicao.trilha.pontosUsados,
        distanciaInformadaApp: Number(distanciaInformadaApp) || 0, duracaoInformadaApp: Number(duracaoInformadaApp) || 0,
        // RN-058 — a espera cobrada é a fechada no embarque (iniciar()).
        taxaEsperaInformadaApp: Number(taxaEspera) || 0, taxaEsperaFechadaNoEmbarque: taxaEsperaSegura,
        totalServicosPersonalizados: totalServicos, valorFranquiaServicosPersonalizados: valorFranquiaServicos,
        // Auditoria do desconto de cupom (quando houve): valor ANTES do
        // desconto, cupom aplicado e passageiro — cupom/rideId/tenantId/
        // timestamp já ficam no próprio evento.
        valorAntesDoCupom: valorFinalBruto, cupomId: corrida.cupomId ?? null,
        cupomCodigo: corrida.cupomId ? corrida.cupomCodigo : null, descontoCupom: descontoAplicado || null,
        passageiroId: corrida.passageiroId,
      },
    });
    void this.notificarPassageiroFinalizacao(corrida, valorFinal).catch((err) =>
      this.logger.warn(`Notificação de finalização falhou (corrida ${id}): ${(err as Error).message}`),
    );

    return corridaFinalizada;
  }

  // Estado 09 — gera os repasses reais (motorista/franquia; a Matriz não
  // participa — D1) na carteira, reaproveitando o Financial Settlement Engine
  // já existente (WalletsService.creditSettlement, mesmo usado por
  // PaymentsService.settle()) — idempotente por referenceId=corrida.id, então
  // reprocessar a mesma corrida (retry manual) nunca duplica saldo.
  private async liquidarRepasses(
    corrida: Corrida,
    comissaoPlataforma: number,
    valorMotorista: number,
    valorFranquiaServicos = 0,
    splitsServicosPersonalizados: { servicoId: string; nome: string; valor: number; motoristaPct: number; franquiaPct: number; valorMotorista: number; valorFranquia: number }[] = [],
  ): Promise<void> {
    // Corrida paga em DINHEIRO (regra de negócio confirmada com o produto): o
    // motorista já recebeu o valor INTEIRO em mãos — creditar o repasse na
    // carteira daria a ele o mesmo dinheiro duas vezes (e, com saque
    // automático, um Pix de um valor que a plataforma nunca recebeu). Em vez
    // disso, a carteira dele é DEBITADA do que é devido à franquia: a comissão
    // da corrida (Porcentagem/Híbrido, já líquida do cupom) + a fatia da
    // franquia nos serviços personalizados. Diária/Mensalidade sem serviços →
    // devido = 0 → nada se mexe (o motorista retém 100%; a franquia já recebe
    // pela diária/mensalidade). Conservação: passageiro pagou
    // valorFinal = valorMotorista + comissao + fatiaServicos; o motorista fica
    // com valorFinal em mãos − devido = valorMotorista. A franquia continua
    // recebendo a retenção exatamente como em Pix/cartão (blocos abaixo) — só
    // muda de onde o dinheiro sai.
    // F6-04 — corrida paga com a Carteira: primeiro cobra o passageiro (libera
    // a reserva e debita o valor final, atômico e idempotente). Falha aqui
    // aborta a liquidação, que o outbox repete — nunca repassa ao motorista
    // uma corrida cuja carteira não foi cobrada.
    if (corrida.pagamentoMetodo === PagamentoMetodo.CARTEIRA_DIGITAL && Number(corrida.valorTotal) > 0) {
      await this.walletsService.capturarReservaCorrida({
        passageiroId: corrida.passageiroId, tenantId: corrida.tenantId, corridaId: corrida.id,
        reserva: Number(corrida.carteiraReservaValor) || 0, valorFinal: Number(corrida.valorTotal),
      });
    }

    const pagoEmDinheiro = corrida.pagamentoMetodo === PagamentoMetodo.DINHEIRO;
    if (pagoEmDinheiro) {
      // RN-064 — passageiro não pagou: o motorista não recebeu o dinheiro,
      // então não deve a comissão nem a franquia recebe a retenção.
      if (corrida.dinheiroStatus === 'NAO_PAGO') return;
      const devidoPeloMotorista = +(Math.max(0, comissaoPlataforma) + Math.max(0, valorFranquiaServicos)).toFixed(2);
      if (corrida.motoristaId && devidoPeloMotorista > 0) {
        const debito = await this.walletsService.debitarComissaoCorridaDinheiro({
          motoristaId: corrida.motoristaId, tenantId: corrida.tenantId, amount: devidoPeloMotorista, corridaId: corrida.id,
        });
        await this.aplicarLimiteDividaMotorista(corrida, debito?.balanceAfter ?? null);
      }
    } else if (valorMotorista > 0) {
      await this.walletsService.creditSettlement({
        ownerId: corrida.motoristaId, ownerType: WalletOwnerType.DRIVER, tenantId: corrida.tenantId,
        amount: valorMotorista, referenceId: corrida.id, description: `Repasse da corrida ${corrida.id}`,
        type: TransactionType.COMISSAO,
      });
      // "Pagamento realizado" — só depois do crédito confirmado na carteira,
      // nunca antes (mesma garantia de notifyRideFinished, que só dispara após
      // o UPDATE de finalizar() já ter sido persistido).
      const motoristaCreditado = await this.motoristasRepository.findOne({ where: { id: corrida.motoristaId } });
      if (motoristaCreditado?.userId) {
        await this.notificationsService.notifyEarnings(
          motoristaCreditado.fcmToken ?? undefined, motoristaCreditado.userId, corrida.tenantId, valorMotorista.toFixed(2),
        );
      }
    }

    // Gate de Correção (Achado 3) — fatia da Franquia na Distribuição
    // Financeira dos serviços personalizados desta corrida. Crédito
    // DIRETO na carteira da franquia, deliberadamente por FORA da cascata
    // `OperationalRule` abaixo (que decide franquia×MATRIZ sobre a comissão
    // da corrida-base) — a regra de negócio da tela Distribuição Financeira
    // é absoluta: a Matriz nunca recebe nada dessa receita, então este
    // valor nunca pode ser submetido a um split que inclua Matriz.
    // `referenceId` derivado (nunca `corrida.id` puro) pra não colidir na
    // idempotência (walletId+referenceId+type) com a retenção da comissão
    // da corrida-base, algumas linhas abaixo, que usa o mesmo tenant/type.
    if (valorFranquiaServicos > 0) {
      await this.walletsService.creditSettlement({
        ownerId: corrida.tenantId, ownerType: WalletOwnerType.TENANT, tenantId: corrida.tenantId,
        amount: valorFranquiaServicos, referenceId: deterministicUuid(`custom-service-split-${corrida.id}`),
        description: `Distribuição Financeira — serviços personalizados da corrida ${corrida.id}`,
        type: TransactionType.COMISSAO,
      });
      await this.auditLogsService.log({
        tenantId: corrida.tenantId, action: 'CUSTOM_SERVICE_SETTLEMENT', resource: 'custom_service_distribuicao', resourceId: corrida.id,
        metadata: { corridaId: corrida.id, valorFranquiaServicos, valorMotoristaServicos: splitsServicosPersonalizados.reduce((a, s) => a + s.valorMotorista, 0), splits: splitsServicosPersonalizados },
      });
    }

    if (!(comissaoPlataforma > 0)) return;

    // D1 / DEC-01 — a Matriz NÃO recebe por corrida (só mensalidade e taxas
    // fixas, doc/FINANCIAL_RULES.md): a comissão inteira da corrida fica com a
    // franquia, que opera a unidade. Antes, a OperationalRule dividia a
    // comissão franquia×Matriz e a fatia da Matriz era debitada da franquia
    // como ROYALTY_RIDE_SPLIT a cada corrida. Os lançamentos ROYALTY_RIDE_SPLIT
    // antigos continuam no razão (histórico) e os leitores (resumoMatriz, DRE
    // da Matriz, abatimento do royalty mensal) só deixam de receber novos.
    await this.walletsService.creditSettlement({
      ownerId: corrida.tenantId, ownerType: WalletOwnerType.TENANT, tenantId: corrida.tenantId,
      amount: comissaoPlataforma, referenceId: corrida.id, description: `Retenção da corrida ${corrida.id} (franquia)`,
      type: TransactionType.COMISSAO,
    });
  }

  // ─── RN-064 — corrida em dinheiro ───────────────────────────────────────
  // Limite de dívida: a comissão de corridas em dinheiro é debitada da
  // carteira do motorista (pode ficar negativa). Passou do limite da franquia
  // (CORRIDAS_CONFIG.limiteDividaMotorista, padrão R$ 200) → bloqueio: sai de
  // operação (OFFLINE) e o "ficar online" recusa (403 DIVIDA_LIMITE) até o
  // saldo voltar para dentro do limite (MotoristasService.setOnlineStatus).
  private async aplicarLimiteDividaMotorista(corrida: Corrida, saldoDepois: number | null): Promise<void> {
    if (!corrida.motoristaId || saldoDepois == null) return;
    const { limiteDividaMotorista } = await this.getConfiguracoesCorridas(corrida.tenantId);
    if (saldoDepois >= -limiteDividaMotorista) return;
    await this.motoristasRepository.update(corrida.motoristaId, {
      bloqueioDividaLimite: limiteDividaMotorista, onlineStatus: MotoristaOnlineStatus.OFFLINE,
    });
    void this.rideEventsService.registrar({
      rideId: corrida.id, tenantId: corrida.tenantId, event: 'SECURITY_EVENT',
      metadata: { tipo: 'MOTORISTA_BLOQUEADO_LIMITE_DIVIDA', motoristaId: corrida.motoristaId, saldo: saldoDepois, limite: limiteDividaMotorista },
    }).catch(() => {});
    void this.auditLogsService.log({
      tenantId: corrida.tenantId, action: 'MOTORISTA_BLOQUEIO_DIVIDA', resource: 'motoristas', resourceId: corrida.motoristaId,
      metadata: { corridaId: corrida.id, saldo: saldoDepois, limite: limiteDividaMotorista },
    });
  }

  /**
   * RN-064 / TELA-31 — o motorista confirma, depois de finalizar, como foi o
   * pagamento em dinheiro. Só o motorista da corrida, só corrida FINALIZADA
   * em DINHEIRO e só uma vez (UPDATE condicional em dinheiro_status PENDENTE).
   *  • recebido: valor recebido ≥ total (o servidor calcula o troco);
   *  • não pagou: a comissão debitada do motorista volta para ele, a retenção
   *    da franquia é estornada e a corrida vira dívida do passageiro, que não
   *    solicita outra corrida até a franquia regularizar.
   */
  async confirmarDinheiroComoMotorista(corridaId: string, userId: string, dto: { recebido: boolean; valorRecebido?: number | null }): Promise<Corrida> {
    const motorista = await this.resolveMotoristaPeloUsuario(userId);
    const corrida = await this.findOne(corridaId);
    if (corrida.motoristaId !== motorista.id) throw new ForbiddenException('Você só confirma o pagamento das suas corridas');
    if (corrida.status !== CorridaStatus.FINALIZADA || corrida.pagamentoMetodo !== PagamentoMetodo.DINHEIRO) {
      throw new BadRequestException('Só corridas finalizadas pagas em dinheiro têm confirmação de recebimento.');
    }
    const total = Number(corrida.valorTotal) || 0;
    let valorRecebido: number | null = null;
    let troco: number | null = null;
    if (dto.recebido) {
      valorRecebido = dto.valorRecebido == null ? total : +Number(dto.valorRecebido).toFixed(2);
      if (!Number.isFinite(valorRecebido) || valorRecebido < total) {
        throw new BadRequestException({ code: 'DINHEIRO_VALOR_MENOR', message: `O valor recebido é menor que o total da corrida (R$ ${total.toFixed(2).replace('.', ',')}). Confira o valor ou registre que o passageiro não pagou.` });
      }
      if (valorRecebido > total + DINHEIRO_TROCO_MAXIMO) {
        throw new BadRequestException({ code: 'DINHEIRO_VALOR_INVALIDO', message: 'Valor recebido fora do plausível para esta corrida.' });
      }
      troco = +(valorRecebido - total).toFixed(2);
    }
    const novo = dto.recebido ? 'RECEBIDO' : 'NAO_PAGO';
    const claim = await this.corridasRepository.update(
      { id: corridaId, dinheiroStatus: 'PENDENTE' } as any,
      {
        dinheiroStatus: novo, dinheiroValorRecebido: valorRecebido, dinheiroTroco: troco, dinheiroConfirmadoAt: new Date(),
        // Achado no teste ponta a ponta: a corrida em dinheiro ficava com
        // pagamentoStatus PENDENTE para sempre — o recibo do painel mostrava
        // "Dinheiro · Pendente" numa corrida paga, e "não pagou" nunca virava
        // RECUSADO (Segurança & Risco conta não-pagamentos por esse status).
        pagamentoStatus: dto.recebido ? PagamentoStatus.APROVADO : PagamentoStatus.RECUSADO,
      },
    );
    if (!claim.affected) {
      const atual = await this.findOne(corridaId);
      // Repetição do mesmo registro (retry do app) = sucesso idempotente.
      if (atual.dinheiroStatus === novo) return atual;
      throw new ConflictException({ code: 'DINHEIRO_JA_CONFIRMADO', message: 'O pagamento desta corrida já foi registrado.' });
    }

    if (!dto.recebido) {
      // Desfaz a liquidação em dinheiro se ela já rodou (idempotente por corrida).
      const devido = +(Number(corrida.comissaoPlataforma) || 0).toFixed(2);
      if (devido > 0) {
        await this.walletsService.creditSettlement({
          ownerId: motorista.id, ownerType: WalletOwnerType.DRIVER, tenantId: corrida.tenantId, amount: devido,
          referenceId: corrida.id, description: `Devolução da comissão — passageiro não pagou a corrida ${corrida.id}`,
          type: TransactionType.ESTORNO,
        }).catch((err) => this.logger.warn(`Devolução da comissão (não pagou) falhou na corrida ${corrida.id}: ${(err as Error).message}`));
        await this.walletsService.reverseSettlement({
          ownerId: corrida.tenantId, tenantId: corrida.tenantId, amount: devido, referenceId: corrida.id,
          description: `Estorno retenção — passageiro não pagou a corrida ${corrida.id}`,
        }).catch((err) => this.logger.warn(`Estorno da retenção (não pagou) falhou na corrida ${corrida.id}: ${(err as Error).message}`));
      }
      void this.auditLogsService.log({
        tenantId: corrida.tenantId, userId, action: 'CORRIDA_DINHEIRO_NAO_PAGO', resource: 'corridas', resourceId: corrida.id,
        metadata: { valorTotal: total, passageiroId: corrida.passageiroId, motoristaId: motorista.id },
      });
    }
    void this.rideEventsService.registrar({
      rideId: corrida.id, tenantId: corrida.tenantId, event: 'PAYMENT_CASH_CONFIRMED',
      metadata: { status: novo, valorTotal: total, valorRecebido, troco, por: userId },
    }).catch(() => {});
    return this.findOne(corridaId);
  }

  /** TELA-32 / F6-01 — resumo reabrível da corrida FINALIZADA, só para o motorista dela. */
  async resumoComoMotorista(corridaId: string, userId: string): Promise<ResumoMotorista> {
    const motorista = await this.resolveMotoristaPeloUsuario(userId);
    const corrida = await this.findOne(corridaId);
    if (corrida.motoristaId !== motorista.id) throw new ForbiddenException('Você só vê o resumo das suas corridas');
    if (corrida.status !== CorridaStatus.FINALIZADA) throw new BadRequestException('O resumo existe só para corrida finalizada.');
    return montarResumoMotorista(corrida);
  }

  /** RN-064 — corrida em dinheiro que o passageiro não pagou (ainda não regularizada). */
  async dividaDinheiroDoPassageiro(passageiroId: string): Promise<{ id: string; valorTotal: number } | null> {
    const linhas: Array<{ id: string; valor_total: string }> = await this.corridasRepository.manager.query(
      `SELECT id, valor_total FROM corridas WHERE passageiro_id = $1 AND dinheiro_status = 'NAO_PAGO' ORDER BY finalizado_at ASC LIMIT 1`,
      [passageiroId],
    );
    const l = Array.isArray(linhas) ? linhas[0] : null;
    return l?.id ? { id: l.id, valorTotal: Number(l.valor_total) } : null;
  }

  /** RN-064 — franquia (ou Matriz) registra o acerto da dívida de uma corrida em dinheiro não paga. */
  async regularizarDinheiro(corridaId: string, requester: RequestingUser & { sub?: string }): Promise<Corrida> {
    const corrida = await this.findOne(corridaId);
    assertTenantAccess(corrida.tenantId, requester);
    const claim = await this.corridasRepository.update(
      { id: corridaId, dinheiroStatus: 'NAO_PAGO' } as any, { dinheiroStatus: 'REGULARIZADO' },
    );
    if (!claim.affected) throw new BadRequestException('Só uma corrida em dinheiro marcada como "não pagou" pode ser regularizada.');
    void this.auditLogsService.log({
      tenantId: corrida.tenantId, userId: requester.sub, action: 'CORRIDA_DINHEIRO_REGULARIZADA', resource: 'corridas', resourceId: corrida.id,
      metadata: { valorTotal: Number(corrida.valorTotal), passageiroId: corrida.passageiroId },
    });
    return this.findOne(corridaId);
  }

  // Missão Enterprise Gold (achado L — Outbox pattern, reconciliação) —
  // chamado pelo SettlementOutboxWorkerService em loop. Reivindica um lote de
  // eventos PENDENTE (SKIP LOCKED — seguro pra N réplicas do backend
  // disputarem o mesmo lote sem se bloquearem) e reexecuta `liquidarRepasses`
  // pra cada um. Reprocessar nunca duplica saldo — `creditSettlement`/
  // `registrarRoyalty` dedupam por `referenceId` (índice único
  // `idx_wallet_tx_settlement_idempotency`), a mesma garantia que já tornava
  // um retry manual seguro antes desta missão. Backoff exponencial (2^tentativas
  // minutos, teto 60min); após `MAX_TENTATIVAS` falhas o evento vai pra
  // FALHA_PERMANENTE (DLQ) — visível em auditoria/Gestão Operacional pra
  // intervenção manual, nunca mais retentado automaticamente.
  private static readonly OUTBOX_MAX_TENTATIVAS = 5;

  async processarLiquidacoesPendentes(batchSize = 20): Promise<{ processados: number; falharam: number }> {
    // Um único UPDATE ... WHERE id IN (SELECT ... FOR UPDATE SKIP LOCKED) já é
    // atômico por natureza (Postgres envolve cada statement isolado na sua
    // própria transação implícita) — não precisa de um BEGIN/COMMIT explícito.
    // Reivindica também linhas presas em EM_PROCESSAMENTO: um worker anterior
    // que morreu DEPOIS de reivindicar mas ANTES de concluir libera o lock da
    // transação ao cair (rollback automático) — SKIP LOCKED garante que só
    // linhas de fato órfãs (sem lock ativo) são pegas de novo, o que é
    // exatamente a recuperação de crash real que este mecanismo precisa.
    // `manager.query()` do driver Postgres devolve uma tupla [rows, rowCount]
    // pra statements que não são SELECT puro (mesmo com RETURNING) — nunca só
    // o array de linhas. Descobrimos isso ao vivo: sem o destructuring, o
    // `for...of` iterava sobre a tupla inteira (o array de linhas E o número
    // de linhas afetadas como "eventos"), gerando `evento.id === undefined` e
    // o TypeORM recusando o update() com "Empty criteria(s)".
    const [pendentes]: [any[], number] = await this.settlementOutboxRepository.manager.query(
      `UPDATE settlement_outbox SET status = $1, updated_at = now()
       WHERE id IN (
         SELECT id FROM settlement_outbox
         WHERE status IN ($1, $2) AND proxima_tentativa_em <= now()
         ORDER BY created_at ASC
         LIMIT $3
         FOR UPDATE SKIP LOCKED
       )
       RETURNING *`,
      [SettlementOutboxStatus.EM_PROCESSAMENTO, SettlementOutboxStatus.PENDENTE, batchSize],
    );

    let processados = 0;
    let falharam = 0;
    for (const raw of pendentes) {
      // `manager.query` devolve colunas snake_case cruas — normaliza pro shape da entidade.
      const evento = {
        id: raw.id, tenantId: raw.tenant_id, corridaId: raw.corrida_id,
        payload: raw.payload, tentativas: raw.tentativas,
      };
      try {
        const corrida = await this.findOne(evento.corridaId);
        await this.liquidarRepasses(
          corrida, evento.payload.comissaoPlataforma, evento.payload.valorMotorista,
          evento.payload.valorFranquiaServicos, evento.payload.splitsServicosPersonalizados,
        );
        await this.settlementOutboxRepository.update(evento.id, { status: SettlementOutboxStatus.PROCESSADO, processadoEm: new Date() });
        processados++;
      } catch (err) {
        falharam++;
        const tentativas = evento.tentativas + 1;
        const esgotou = tentativas >= CorridasService.OUTBOX_MAX_TENTATIVAS;
        const backoffMin = Math.min(60, 2 ** tentativas);
        await this.settlementOutboxRepository.update(evento.id, {
          status: esgotou ? SettlementOutboxStatus.FALHA_PERMANENTE : SettlementOutboxStatus.PENDENTE,
          tentativas,
          proximaTentativaEm: new Date(Date.now() + backoffMin * 60_000),
          ultimoErro: (err as Error).message?.slice(0, 500) ?? 'erro desconhecido',
        });
        this.logger.warn(`Reconciliação de liquidação falhou pra corrida ${evento.corridaId} (tentativa ${tentativas}${esgotou ? ', DLQ' : ''}): ${(err as Error).message}`);
        if (esgotou) {
          void this.auditLogsService.log({
            tenantId: evento.tenantId, action: 'SETTLEMENT_OUTBOX_DLQ', resource: 'settlement_outbox', resourceId: evento.id,
            metadata: { corridaId: evento.corridaId, tentativas, ultimoErro: (err as Error).message },
          });
        }
      }
    }
    return { processados, falharam };
  }

  // Missão Enterprise Gold (achado C2 — Regras Operacionais,
  // `exigirConfirmacaoPassageiro`) — o próprio passageiro da corrida confirma
  // (nunca a Matriz agindo por ele — a confirmação é uma declaração de
  // vontade da pessoa, diferente de qualquer outra ação administrativa deste
  // módulo). Idempotente: confirmar de novo não é erro.
  async confirmarServicoPassageiro(id: string, requester: RequestingUser & { sub?: string }): Promise<Corrida> {
    const corrida = await this.findOne(id);
    if (!MASTER_ROLES.includes(requester.role)) {
      if (!requester.sub) throw new ForbiddenException('Sessão inválida');
      const passageiro = await this.resolvePassageiroPeloUsuario(requester.sub);
      if (corrida.passageiroId !== passageiro.id) {
        throw new ForbiddenException('Você só pode confirmar a sua própria corrida');
      }
    }
    if (corrida.confirmacaoPassageiroPendente) {
      await this.corridasRepository.update(id, { confirmacaoPassageiroPendente: false, confirmacaoPassageiroEm: new Date() });
    }
    return this.findOne(id);
  }

  // Missão Enterprise Gold (achado C2 — Regras Operacionais,
  // `exigirAprovacaoOperacional`) — workflow real PENDENTE→APROVADA/REJEITADA.
  // Só papéis de staff (MANAGER/TENANT_ADMIN travado no próprio tenant,
  // Matriz global) — nunca o próprio passageiro/motorista da corrida.
  async aprovarOperacional(
    id: string, aprovar: boolean, motivo: string | undefined, requester: RequestingUser & { sub?: string },
  ): Promise<Corrida> {
    const corrida = await this.findOne(id);
    if (!MASTER_ROLES.includes(requester.role)) assertTenantAccess(corrida.tenantId, requester);
    if (corrida.aprovacaoOperacionalStatus !== 'PENDENTE') {
      throw new BadRequestException('Esta corrida não está aguardando aprovação operacional');
    }
    await this.corridasRepository.update(id, {
      aprovacaoOperacionalStatus: aprovar ? 'APROVADA' : 'REJEITADA',
      aprovacaoOperacionalPor: requester.sub ?? null,
      aprovacaoOperacionalEm: new Date(),
      aprovacaoOperacionalMotivo: motivo ?? null,
    });
    void this.auditLogsService.log({
      tenantId: corrida.tenantId, userId: requester.sub, action: aprovar ? 'CORRIDA_APROVACAO_OPERACIONAL_APROVADA' : 'CORRIDA_APROVACAO_OPERACIONAL_REJEITADA',
      resource: 'corridas', resourceId: id, metadata: { motivo: motivo ?? null },
    });
    if (aprovar) {
      const atualizada = await this.findOne(id);
      // Libera o motor de despacho automático que iniciarDespacho() suspendeu
      // na criação — mesmo caminho real usado por qualquer outra corrida.
      void this.iniciarDespacho(atualizada).catch((err) =>
        this.logger.warn(`Despacho pós-aprovação operacional falhou (corrida ${id}): ${(err as Error).message}`),
      );
      return atualizada;
    }
    // Missão Enterprise Gold Final (achado M) — antes disto, rejeitar deixava
    // a corrida presa pra sempre em SOLICITADA (nenhum motor de despacho
    // rodava, e nada cancelava): o passageiro via "Procurando motorista"
    // indefinidamente, sem qualquer forma real de sair desse estado pelo
    // app. Reaproveita cancelar() pra ganhar os mesmos efeitos colaterais já
    // certificados (reversão de pagamento, evento WS ride.cancelled que o
    // app já escuta, auditoria) — mesmo padrão de cancelarPendentesDoTenant.
    return this.cancelar(id, CancelamentoMotivo.REJEITADA_OPERACIONALMENTE, motivo ?? 'Aprovação operacional rejeitada pela operação.');
  }

  async cancelar(
    id: string, motivo: CancelamentoMotivo, descricao?: string,
    requester?: RequestingUser & { sub?: string },
  ): Promise<Corrida> {
    const corrida = await this.findOne(id);
    const { cancelledBy, cancelledByRole } = await this.assertPodeCancelar(corrida, requester);

    const isCancelable = [
      CorridaStatus.SOLICITADA,
      CorridaStatus.AGUARDANDO_PAGAMENTO,
      CorridaStatus.BUSCANDO_MOTORISTA,
      CorridaStatus.MOTORISTA_ACEITO,
      CorridaStatus.MOTORISTA_A_CAMINHO,
      CorridaStatus.MOTORISTA_CHEGOU,
    ].includes(corrida.status);

    // EST-01 — política: depois do embarque não há cancelamento (a doc dizia
    // "a partir de qualquer estado anterior à finalização", o código nunca
    // permitiu). A viagem termina no destino ou, em emergência, pelo SOS.
    if (corrida.status === CorridaStatus.EM_ANDAMENTO) {
      throw new BadRequestException('Corrida em andamento não pode ser cancelada: finalize no destino ou, em emergência, use o SOS.');
    }
    if (!isCancelable) {
      throw new BadRequestException('Corrida não pode ser cancelada no status atual');
    }

    // RN-056 — o motivo é do papel de quem cancela, não do que o cliente diz.
    if (requester && !motivosPermitidos(requester.role, corrida.status).includes(motivo)) {
      throw new BadRequestException(`Motivo de cancelamento ${motivo} não é permitido para este perfil`);
    }
    // RN-057 — no-show só com o motorista no local e a tolerância vencida.
    if (motivo === CancelamentoMotivo.PASSAGEIRO_AUSENTE) await this.assertNoShowLiberado(corrida, requester);
    // RN-056 / EST-04 — desistência do motorista antes do embarque: a corrida
    // volta à busca (sem ele) em vez de terminar para o passageiro.
    if (corrida.motoristaId && deveRedespachar(motivo, corrida.status)) {
      return this.redespacharAposDesistencia(corrida, descricao, cancelledBy, cancelledByRole);
    }

    // 2ª passada (verificação): trava atômica também no cancelamento — dois
    // cancelamentos concorrentes passavam ambos pela checagem de status e
    // disparavam RIDE_CANCELLED / notificação / reversão de pagamento em
    // duplicidade. Mesmo padrão de finalizar()/iniciar().
    const canceladoAt = new Date();
    // RN-055 — a taxa do passageiro é decidida aqui, pelo status e pelo tempo
    // desde o aceite, com os valores da categoria; o cliente não informa nada.
    // RN-057 — o no-show (MOTORISTA_CHEGOU) cobra a mesma taxa da categoria.
    const taxa = motivo === CancelamentoMotivo.PASSAGEIRO_CANCELOU || motivo === CancelamentoMotivo.PASSAGEIRO_AUSENTE
      ? await this.taxaCancelamentoDaCorrida(corrida, canceladoAt)
      : null;
    const taxaDevida = taxa?.cobravel ? taxa.valor : null;
    const claim = await this.corridasRepository.update(
      { id, status: In([
        CorridaStatus.SOLICITADA, CorridaStatus.AGUARDANDO_PAGAMENTO, CorridaStatus.BUSCANDO_MOTORISTA, CorridaStatus.MOTORISTA_ACEITO,
        CorridaStatus.MOTORISTA_A_CAMINHO, CorridaStatus.MOTORISTA_CHEGOU,
      ]) },
      {
        status: CorridaStatus.CANCELADA,
        cancelamentoMotivo: motivo,
        cancelamentoDescricao: descricao,
        canceladoAt,
        ...(taxaDevida ? { taxaCancelamento: taxaDevida } : {}),
      },
    );
    if (!claim.affected) {
      throw new ConflictException('Corrida não pode ser cancelada no status atual — o estado mudou');
    }
    return this.aposCancelamento(corrida, motivo, descricao, canceladoAt, cancelledBy, cancelledByRole, taxaDevida);
  }

  // Hardening P-04: antes esta rota não tinha @Roles, @CurrentUser nem
  // escopo de tenant — qualquer usuário autenticado cancelava QUALQUER
  // corrida (disparando estorno de pagamento). Agora: PASSENGER só a
  // própria, DRIVER só a atribuída, admin travado no tenant, Matriz global.
  // Também guarda a consulta da taxa (RN-055) — mesma posse.
  private async assertPodeCancelar(
    corrida: Corrida, requester?: RequestingUser & { sub?: string },
  ): Promise<{ cancelledBy: string | null; cancelledByRole: string | null }> {
    let cancelledBy: string | null = null;
    let cancelledByRole: string | null = null;
    if (requester) {
      cancelledBy = requester.sub ?? null;
      cancelledByRole = requester.role ?? null;
      if (requester.role === Role.PASSENGER) {
        if (!requester.sub) throw new ForbiddenException('Sessão inválida');
        const passageiro = await this.resolvePassageiroPeloUsuario(requester.sub);
        if (corrida.passageiroId !== passageiro.id) {
          throw new ForbiddenException('Você só pode cancelar a sua própria corrida');
        }
      } else if (requester.role === Role.DRIVER) {
        if (!requester.sub) throw new ForbiddenException('Sessão inválida');
        const motorista = await this.motoristasRepository.findOne({ where: { userId: requester.sub } });
        if (!motorista || corrida.motoristaId !== motorista.id) {
          throw new ForbiddenException('Você só pode cancelar a corrida atribuída a você');
        }
      } else if (!MASTER_ROLES.includes(requester.role)) {
        assertTenantAccess(corrida.tenantId, requester);
      }
    }
    return { cancelledBy, cancelledByRole };
  }

  // Efeitos de um cancelamento já gravado (UPDATE condicional venceu).
  private async aposCancelamento(
    corrida: Corrida, motivo: CancelamentoMotivo, descricao: string | undefined, canceladoAt: Date,
    cancelledBy: string | null, cancelledByRole: string | null, taxaDevida: number | null,
  ): Promise<Corrida> {
    const id = corrida.id;
    // P-04: trilha de auditoria — quem/qual papel/quando. `cancelledBy`/
    // `cancelledByRole` vão pro rastro em ride_events (SECURITY_EVENT), sem
    // coluna nova. `ride.cancelled` (minúsculo) mantido — é o nome que o mobile
    // escuta em useRideSocket.ts. RIDE_CANCELLED continua o evento persistido.
    this.eventsGateway.broadcastToRide(id, 'ride.cancelled', { corridaId: id, motivo, descricao: descricao ?? null });
    void this.rideEventsService.registrar({
      rideId: id, tenantId: corrida.tenantId, event: 'RIDE_CANCELLED',
      metadata: { motivo, descricao: descricao ?? null, cancelledBy, cancelledByRole, canceladoAt: canceladoAt.toISOString(), taxaCancelamento: taxaDevida },
    });
    void this.rideEventsService.registrar({
      rideId: id, tenantId: corrida.tenantId, event: 'SECURITY_EVENT',
      metadata: { tipo: 'RIDE_CANCELLED', cancelledBy, cancelledByRole, motivo },
    }).catch(() => {});
    // Reversão do pagamento (libera reserva da Carteira / estorna cartão já
    // cobrado / cancela cobrança Pix pendente) — best-effort, nunca desfaz o
    // cancelamento já persistido acima se a reversão falhar. RN-055/057: a
    // taxa devida é cobrada DEPOIS da reversão (a reserva da Carteira volta
    // ao saldo antes do débito da taxa).
    void this.reverterPagamento(corrida)
      .catch((err) => this.logger.warn(`Reversão de pagamento falhou pra corrida ${id}: ${(err as Error).message}`))
      .then(() => (taxaDevida ? this.cobrarTaxaCancelamento(corrida, taxaDevida, motivo) : undefined))
      .catch((err) => this.logger.warn(`Cobrança da taxa de cancelamento falhou pra corrida ${id}: ${(err as Error).message}`));
    // Missão Enterprise Gold (achado C2 — Regras Operacionais,
    // `aplicarMulta`/`permitirCancelamentoSemMulta`) — só quando o
    // CANCELAMENTO É do passageiro (cobrar multa de um cancelamento por
    // franquia suspensa ou falha técnica da plataforma não faria sentido de
    // produto). Best-effort, mesmo padrão de reverterPagamento acima — nunca
    // desfaz o cancelamento já persistido.
    if (motivo === CancelamentoMotivo.PASSAGEIRO_CANCELOU && (corrida.serviceOptionIds ?? []).length > 0) {
      void this.aplicarMultaCancelamento(corrida).catch((err) =>
        this.logger.warn(`Multa de cancelamento falhou pra corrida ${id}: ${(err as Error).message}`),
      );
    }
    // Motorista já sabia se foi ele quem cancelou (MOTORISTA_CANCELOU) — só
    // notifica quando a corrida tinha motorista designado e o cancelamento
    // veio de outra origem (passageiro, timeout, etc.).
    if (corrida.motoristaId && motivo !== CancelamentoMotivo.MOTORISTA_CANCELOU) {
      void this.notificarMotoristaCancelamento(corrida, motivo).catch((err) =>
        this.logger.warn(`Notificação de cancelamento falhou (corrida ${id}): ${(err as Error).message}`),
      );
    }
    // P0-22 / PUSH-02 — espelho do bloco acima pro passageiro: não avisa
    // quando foi ele mesmo quem cancelou (papel de quem pediu) nem quando a
    // operação cancelou em nome dele (PASSAGEIRO_CANCELOU).
    if (cancelledByRole !== Role.PASSENGER && motivo !== CancelamentoMotivo.PASSAGEIRO_CANCELOU) {
      void this.notificarPassageiroCancelamento(corrida, motivo).catch((err) =>
        this.logger.warn(`Push de cancelamento ao passageiro falhou (corrida ${id}): ${(err as Error).message}`),
      );
    }
    return this.findOne(id);
  }

  // Gate 7 (Production Readiness): chamado por TenantsService.suspend()/
  // block() via ModuleRef (evita import circular — CorridasModule já
  // depende de HeatmapModule/PassageirosModule, que importam TenantsModule).
  // Cancela toda corrida do tenant que ainda não embarcou o passageiro
  // (SOLICITADA..MOTORISTA_CHEGOU) — decisão de produto documentada em
  // TenantsService: EM_ANDAMENTO nunca é interrompida à força (passageiro já
  // está no veículo), só bloqueia corrida NOVA. Reaproveita cancelar() pra
  // manter os mesmos efeitos colaterais (reversão de pagamento, WS, evento).
  async cancelarPendentesDoTenant(tenantId: string, motivo: CancelamentoMotivo): Promise<number> {
    const pendentes = await this.corridasRepository.find({
      where: {
        tenantId,
        status: In([
          CorridaStatus.SOLICITADA, CorridaStatus.AGUARDANDO_PAGAMENTO, CorridaStatus.BUSCANDO_MOTORISTA, CorridaStatus.MOTORISTA_ACEITO,
          CorridaStatus.MOTORISTA_A_CAMINHO, CorridaStatus.MOTORISTA_CHEGOU,
        ]),
      },
      select: { id: true },
    });
    let canceladas = 0;
    for (const { id } of pendentes) {
      try {
        await this.cancelar(id, motivo, 'Franquia suspensa/bloqueada pela Matriz');
        canceladas += 1;
      } catch (err) {
        // Best-effort: uma corrida que mudou de estado entre o find() e o
        // cancelar() (ex.: motorista acabou de iniciar) não deve travar as
        // demais — ela segue seu curso normal (não é um erro real aqui).
        this.logger.warn(`Não foi possível cancelar corrida ${id} por suspensão de tenant: ${(err as Error).message}`);
      }
    }
    return canceladas;
  }

  // RN-057 — antes o motorista mandava PASSAGEIRO_AUSENTE em qualquer status
  // e a qualquer momento (o app só escondia o botão). Agora: só em
  // MOTORISTA_CHEGOU e, para o motorista, depois da tolerância contada da
  // abertura da espera no servidor. A operação (admin) pode registrar o
  // no-show sem esperar a tolerância.
  private async assertNoShowLiberado(corrida: Corrida, requester?: RequestingUser & { sub?: string }): Promise<void> {
    if (corrida.status !== CorridaStatus.MOTORISTA_CHEGOU) {
      throw new BadRequestException('Passageiro ausente só pode ser registrado com o motorista no local de embarque');
    }
    if (requester?.role !== Role.DRIVER) return;
    const { toleranciaMin } = await this.regraEspera(corrida);
    const liberadoEm = noShowLiberadoEm(corrida.waitingStartedAt ?? null, toleranciaMin);
    if (!liberadoEm) throw new BadRequestException('A espera pelo passageiro ainda não foi aberta');
    const faltaMs = liberadoEm.getTime() - Date.now();
    if (faltaMs > 0) {
      throw new BadRequestException(`Aguarde a tolerância de espera: o passageiro ausente pode ser registrado em ${Math.ceil(faltaMs / 60_000)} min`);
    }
  }

  // RN-057 / RN-058 — tolerância e valores da espera: os da categoria quando
  // configurados, senão o tempo de espera gratuito do tenant.
  private async regraEspera(
    corrida: Corrida, cfgTenant?: { tempoEsperaGratuitoMinutos: number },
  ): Promise<{ toleranciaMin: number; valorPorMinuto: number; maxMinutos: number }> {
    const [categoria, cfg] = await Promise.all([
      corrida.categoriaId
        ? this.serviceCategoriesRepository.findOne({ where: { id: corrida.categoriaId, tenantId: corrida.tenantId } })
        : Promise.resolve(null),
      cfgTenant ?? this.getConfiguracoesCorridas(corrida.tenantId),
    ]);
    return {
      toleranciaMin: toleranciaEsperaMin(categoria?.toleranceMinutes, cfg.tempoEsperaGratuitoMinutos),
      valorPorMinuto: Math.max(0, Number(categoria?.waitFeePerMinute) || 0),
      maxMinutos: Math.max(0, Number(categoria?.maxWaitMinutes) || 0),
    };
  }

  // RN-055 — o que o app mostra antes de confirmar o cancelamento: mesma
  // função que o cancelar() aplica, então o valor exibido é o cobrado.
  async consultarTaxaCancelamento(id: string, requester: RequestingUser & { sub?: string }): Promise<TaxaCancelamento> {
    const corrida = await this.findOne(id);
    await this.assertPodeCancelar(corrida, requester);
    return this.taxaCancelamentoDaCorrida(corrida, new Date());
  }

  private async taxaCancelamentoDaCorrida(corrida: Corrida, agora: Date): Promise<TaxaCancelamento> {
    const categoria = corrida.categoriaId
      ? await this.serviceCategoriesRepository.findOne({ where: { id: corrida.categoriaId, tenantId: corrida.tenantId } })
      : null;
    return calcularTaxaCancelamento({
      status: corrida.status, aceitoAt: corrida.aceitoAt ?? null, agora,
      cancellationFee: categoria?.cancellationFee, freeCancellationMinutes: categoria?.freeCancellationMinutes,
    });
  }

  // RN-055 / RN-057 — cobra a taxa devida do saldo da carteira do passageiro
  // (mesmo débito da multa de serviços, nunca deixa saldo negativo) e repassa
  // o que foi cobrado ao motorista que se deslocou. O que o saldo não cobriu
  // fica registrado em `taxaCancelamento` (devido) × `taxaCancelamentoCobrada`.
  private async cobrarTaxaCancelamento(corrida: Corrida, valor: number, motivo: CancelamentoMotivo): Promise<void> {
    const rotulo = CANCELAMENTO_MOTIVO_LABEL[motivo] ?? motivo;
    const cobrado = await this.walletsService.debitarSaldoInterno(
      corrida.passageiroId, valor, `Taxa de cancelamento — corrida ${corrida.id} (${rotulo})`, corrida.tenantId,
    );
    await this.corridasRepository.update(corrida.id, { taxaCancelamentoCobrada: cobrado });
    if (cobrado > 0 && corrida.motoristaId) {
      await this.walletsService.creditSettlement({
        ownerId: corrida.motoristaId, ownerType: WalletOwnerType.DRIVER, tenantId: corrida.tenantId,
        amount: cobrado, referenceId: deterministicUuid(`cancel-fee-${corrida.id}`),
        description: `Compensação de cancelamento — corrida ${corrida.id} (${rotulo})`,
        type: TransactionType.CREDITO,
      });
    }
  }

  // RN-056 / EST-04 — MOTORISTA_ACEITO/A_CAMINHO/CHEGOU → BUSCANDO_MOTORISTA.
  // Atômico (só se a corrida ainda é deste motorista e não embarcou), limpa o
  // que era do motorista que saiu e o põe na lista de quem recusou — a nova
  // busca não o convoca de novo. O pagamento (reserva/pré-autorização) segue
  // com a corrida; a janela de busca recomeça (iniciarDespacho em modo
  // redespacho regrava despacho_iniciado_at — ver tempoDoDespacho).
  private async redespacharAposDesistencia(
    corrida: Corrida, descricao: string | undefined, cancelledBy: string | null, cancelledByRole: string | null,
  ): Promise<Corrida> {
    const motoristaAnterior = corrida.motoristaId;
    const excluir = Array.from(new Set([...(corrida.motoristasRecusaram ?? []), motoristaAnterior]));
    const claim = await this.corridasRepository.update(
      { id: corrida.id, motoristaId: motoristaAnterior, status: In(STATUS_REDESPACHO) },
      {
        status: CorridaStatus.BUSCANDO_MOTORISTA, motoristaId: null, veiculoId: null,
        aceitoAt: null, aceitoLat: null, aceitoLng: null,
        arrivalZoneEnteredAt: null, readyForArrivalAt: null,
        arrivedAt: null, arrivedLat: null, arrivedLng: null, waitingStartedAt: null,
        motoristasConvocados: null, motoristasRecusaram: excluir,
      } as unknown as Partial<Corrida>,
    );
    if (!claim.affected) {
      throw new ConflictException('Corrida não pode ser cancelada no status atual — o estado mudou');
    }
    await this.rideEventsService.registrar({
      rideId: corrida.id, tenantId: corrida.tenantId, event: 'RIDE_REDISPATCHED',
      metadata: { motoristaAnterior, descricao: descricao ?? null, cancelledBy, cancelledByRole, statusAnterior: corrida.status },
    }).catch(() => {});
    this.eventsGateway.broadcastToRide(corrida.id, 'ride.redispatched', { corridaId: corrida.id });
    void this.passageirosRepository.findOne({ where: { id: corrida.passageiroId } }).then((p) => p
      && this.notificationsService.notifyRideRedispatched(p.fcmToken ?? undefined, p.userId ?? p.id, corrida.tenantId, corrida.id))
      .catch((err) => this.logger.warn(`Push de redespacho falhou (corrida ${corrida.id}): ${(err as Error).message}`));
    const atualizada = await this.findOne(corrida.id);
    void this.iniciarDespacho(atualizada, excluir, true).catch((err) =>
      this.logger.warn(`Redespacho falhou (corrida ${corrida.id}): ${(err as Error).message}`),
    );
    return atualizada;
  }

  private async notificarMotoristaCancelamento(corrida: Corrida, motivo: CancelamentoMotivo): Promise<void> {
    const motorista = await this.motoristasRepository.findOne({ where: { id: corrida.motoristaId } });
    if (!motorista?.userId) return;
    await this.notificationsService.notifyRideCancelled(
      motorista.fcmToken ?? undefined, motorista.userId, corrida.tenantId, corrida.id,
      CANCELAMENTO_MOTIVO_LABEL[motivo] ?? motivo,
    );
  }

  async atualizarStatus(id: string, status: CorridaStatus, requester: RequestingUser & { sub?: string }, lat?: number, lng?: number): Promise<Corrida> {
    const corrida = await this.findOne(id);
    if (!MASTER_ROLES.includes(requester.role) && corrida.tenantId !== requester.tenantId) {
      throw new ForbiddenException('Acesso negado a corrida de outro tenant');
    }
    // C-04 (hardening): um DRIVER só transiciona a PRÓPRIA corrida atribuída —
    // antes, qualquer motorista do tenant empurrava os estados intermediários
    // (a caminho / chegou) de uma corrida de outro motorista, disparando
    // notificação falsa ao passageiro. Mesma checagem já aplicada em
    // iniciar()/finalizar()/cancelar() via assertCorridaDoMotorista.
    if (requester.role === Role.DRIVER) {
      await this.assertCorridaDoMotorista(corrida, requester, 'atualizar o status d');
    }
    if (!GENERIC_STATUS_TARGETS.includes(status)) {
      throw new BadRequestException(
        `Transição para ${status} deve usar o endpoint dedicado (aceitar/iniciar/finalizar/cancelar), não PATCH /:id/status`,
      );
    }
    // P0-06 / RN-050 — PATCH genérico não pula a confirmação do pagamento
    // (ex.: SOLICITADA → BUSCANDO_MOTORISTA com cartão recusado/pendente).
    this.assertPagamentoGarantido(corrida);
    const currentIndex = LIFECYCLE_ORDER.indexOf(corrida.status);
    const targetIndex = LIFECYCLE_ORDER.indexOf(status);
    if (currentIndex === -1 || targetIndex !== currentIndex + 1) {
      throw new BadRequestException(`Corrida não pode ir de ${corrida.status} para ${status}`);
    }

    // Estado 04 — Cheguei ao Local: além do status, persiste o momento/posição
    // reais da chegada e já abre a janela de espera (Estado 05 não tem status
    // próprio — é o mesmo MOTORISTA_CHEGOU com waitingStartedAt preenchido).
    // RN-059 — antes o "Cheguei" valia de qualquer lugar (o app só
    // destacava o botão perto do embarque). O motorista precisa estar na zona
    // de chegada; a operação (admin) pode registrar sem a prova.
    if (status === CorridaStatus.MOTORISTA_CHEGOU && requester.role === Role.DRIVER) {
      const chegada = chegadaNoEmbarque({
        origemLat: corrida.origemLat, origemLng: corrida.origemLng, lat, lng,
        arrivalZoneEnteredAt: corrida.arrivalZoneEnteredAt ?? null,
      });
      if (!chegada.permitido) {
        throw new BadRequestException(chegada.distanciaKm != null
          ? `Você ainda está a ${Math.round(chegada.distanciaKm * 1000)} m do local de embarque — chegue mais perto para confirmar a chegada`
          : 'Não foi possível confirmar sua localização. Ative o GPS e tente de novo perto do local de embarque.');
      }
    }
    const extra: Partial<Corrida> = {};
    if (status === CorridaStatus.MOTORISTA_CHEGOU) {
      extra.arrivedAt = new Date();
      extra.arrivedLat = lat ?? null;
      extra.arrivedLng = lng ?? null;
      extra.waitingStartedAt = new Date();
    }
    // 2ª passada (verificação): transição atômica também aqui — o UPDATE só
    // afeta linha se o status ainda for o de origem esperado; evita que duas
    // requisições concorrentes disparem DRIVER_EN_ROUTE/DRIVER_ARRIVED duas vezes.
    const claim = await this.corridasRepository.update(
      { id, status: corrida.status },
      { status, ...extra },
    );
    if (!claim.affected) {
      throw new ConflictException(`Corrida não está mais em ${corrida.status} — outra requisição já a transicionou`);
    }

    if (status === CorridaStatus.MOTORISTA_A_CAMINHO) {
      void this.rideEventsService.registrar({ rideId: id, tenantId: corrida.tenantId, event: 'DRIVER_EN_ROUTE' });
      void this.notificarPassageiroACaminho(corrida).catch((err) =>
        this.logger.warn(`Notificação de motorista a caminho falhou (corrida ${id}): ${(err as Error).message}`),
      );
    } else if (status === CorridaStatus.MOTORISTA_CHEGOU) {
      void this.rideEventsService.registrar({
        rideId: id, tenantId: corrida.tenantId, event: 'DRIVER_ARRIVED',
        latitude: lat ?? null, longitude: lng ?? null,
      });
      void this.rideEventsService.registrar({ rideId: id, tenantId: corrida.tenantId, event: 'WAITING_PASSENGER' });
      void this.notificarPassageiroChegada(corrida).catch((err) =>
        this.logger.warn(`Notificação de chegada falhou (corrida ${id}): ${(err as Error).message}`),
      );
    }

    return this.findOne(id);
  }

  // Split 2 (Card 01) / Card 02 — cálculo de distâncias/tarifa comum às duas
  // telas do motorista (oferta pendente e corrida já aceita): mesma fonte de
  // verdade, pra nunca o valor mudar entre o que o motorista viu ao aceitar e
  // o que vê depois de aceito. Distâncias/tempos são ESTIMATIVAS em linha
  // reta (haversine) — não existe roteamento real (Google Directions) no
  // backend hoje; tempo deriva de uma velocidade média urbana fixa (ver
  // VELOCIDADE_MEDIA_URBANA_KMH), nunca um valor "exato" fabricado.
  // Extraído de calcularCorridaFinanceiro (Split 2, comentário abaixo) — a
  // MESMA fórmula (tarifa base via PricingRulesService com fallback pra
  // ServiceCategory, Tarifas Dinâmicas, soma de serviços personalizados),
  // agora reaproveitável por qualquer chamador que já tenha
  // distância/tempo em mãos: tanto a oferta pendente do motorista (abaixo)
  // quanto a nova estimativa pré-corrida do passageiro (estimarCorrida).
  // Nunca duplica a regra — as duas telas sempre concordam no mesmo cálculo.
  private async calcularTarifaPorDistancia(
    tenantId: string, distanciaKm: number, tempoMin: number,
    categoriaId: string | null, serviceOptionIds: string[] | null | undefined,
    at: Date = new Date(),
    geo?: { origem?: { lat: number; lng: number } | null; destino?: { lat: number; lng: number } | null },
  ) {
    // A categoria é resolvida sem escopo aqui de propósito: a validação de
    // tenant/ativo acontece na CRIAÇÃO da corrida (CAT-03), este é só o
    // recálculo de uma corrida/estimativa já validada.
    const categoria = categoriaId
      ? await this.serviceCategoriesRepository.findOne({ where: { id: categoriaId } })
      : null;

    // CAT-04: motor ÚNICO de tarifa. A ordem (PricingRule → categoria →
    // dinâmica → serviços) e a filtragem de serviços por compatibilidade
    // REAL com a categoria (config.compatibilidade.categoriasPermitidas,
    // nunca o agrupamento visual — CAT-01) vivem em CategoryPricingEngine.
    const r = await this.pricingEngine.computeFare({
      tenantId,
      distanceKm: distanciaKm,
      timeMin: tempoMin,
      category: categoria,
      serviceOptionIds,
      at,
      origem: geo?.origem ?? null,
      destino: geo?.destino ?? null,
    });

    return {
      categoria,
      servicosSolicitados: r.servicosSolicitados,
      tarifaBase: r.tarifaBase,
      totalServicos: r.totalServicos,
      taxasAdicionais: r.taxasAdicionais,
      total: r.total,
      acrescimoPercentual: r.acrescimoPercentual,
      acrescimoFixo: r.acrescimoFixo,
    };
  }

  // Split 2 (Card 01) / Card 02 — cálculo de distâncias/tarifa comum às duas
  // telas do motorista (oferta pendente e corrida já aceita): mesma fonte de
  // verdade, pra nunca o valor mudar entre o que o motorista viu ao aceitar e
  // o que vê depois de aceito. Distâncias/tempos são ESTIMATIVAS em linha
  // reta (haversine) — não existe roteamento real (Google Directions) no
  // backend hoje; tempo deriva de uma velocidade média urbana fixa (ver
  // VELOCIDADE_MEDIA_URBANA_KMH), nunca um valor "exato" fabricado.
  private async calcularCorridaFinanceiro(corrida: Corrida, motoristaId: string) {
    const posicoes = await this.trackingService.getDriverPositions({ role: Role.MASTER_ADMIN, tenantId: undefined }, corrida.tenantId);

    const posicaoMotorista = posicoes.find((p) => p.driverId === motoristaId);
    const distanciaEmbarqueKm = posicaoMotorista && corrida.origemLat != null && corrida.origemLng != null
      ? +haversineKm(Number(posicaoMotorista.lat), Number(posicaoMotorista.lng), Number(corrida.origemLat), Number(corrida.origemLng)).toFixed(1)
      : 0;
    // RN-041 — corrida nascida de cotação mostra o preço TRAVADO nela (rota
    // real, mesmos números que o passageiro aceitou e que finalizar() cobra).
    // Antes estas telas recalculavam em linha reta: o passageiro confirmava
    // R$ 14,20 e, depois do aceite, via "Valor estimado: R$ 12,20" (motorista
    // idem, inclusive no ganho dele).
    const cotacao = corrida.cotacaoId && this.cotacoes
      ? await this.cotacoes.daCorrida(corrida.cotacaoId, corrida.tenantId).catch(() => null)
      : null;
    const distanciaCorridaKm = cotacao
      ? +Number(cotacao.distanciaKm).toFixed(1)
      : corrida.origemLat != null && corrida.origemLng != null && corrida.destinoLat != null && corrida.destinoLng != null
        ? +haversineKm(Number(corrida.origemLat), Number(corrida.origemLng), Number(corrida.destinoLat), Number(corrida.destinoLng)).toFixed(1)
        : 0;
    const tempoEmbarqueMin = kmParaMinutos(distanciaEmbarqueKm);
    const tempoCorridaMin = cotacao ? Math.round(Number(cotacao.tempoMin)) : kmParaMinutos(distanciaCorridaKm);

    const calculado =
      await this.calcularTarifaPorDistancia(corrida.tenantId, distanciaCorridaKm, tempoCorridaMin, corrida.categoriaId, corrida.serviceOptionIds);
    const { categoria, servicosSolicitados } = calculado;
    let { tarifaBase, totalServicos, taxasAdicionais, total } = calculado;
    if (cotacao) {
      tarifaBase = Number(cotacao.tarifaBase);
      totalServicos = Number(cotacao.totalServicos);
      taxasAdicionais = Number(cotacao.taxasAdicionais);
      total = Number(cotacao.total);
    } else if (corrida.valorCotado != null) {
      total = Number(corrida.valorCotado);
    }

    return {
      categoria, servicosSolicitados, posicaoMotorista,
      distanciaEmbarqueKm, tempoEmbarqueMin, distanciaCorridaKm, tempoCorridaMin,
      tarifaBase, totalServicos, taxasAdicionais, total,
    };
  }

  // Tela de Solicitar Corrida (app passageiro) — estimativa ANTES de criar a
  // corrida (BR-RIDE-024: recalculada a cada mudança de categoria/serviços).
  // Reaproveita a MESMA fórmula real de tarifa (calcularTarifaPorDistancia)
  // — nunca um cálculo local/paralelo no app. RN-042 (Etapa 3): distância e
  // tempo pela rota real passando pelas paradas (RotaEstimativaService →
  // Google Routes), com o fallback documentado (linha reta × fator de rota)
  // quando a rota real não está disponível — `fonteRota` na resposta diz qual.
  async estimarCorrida(params: {
    tenantId: string; origemLat: number; origemLng: number; destinoLat: number; destinoLng: number;
    paradas?: { lat: number; lng: number }[]; categoriaId?: string; serviceOptionIds?: string[];
    // Cupom (opcional): quando informado, o desconto entra no `total` desta
    // estimativa. `passageiroId` ausente (ex.: pré-visualização antes de
    // resolver qual passageiro vai confirmar) só desabilita o check de
    // limiteUsoPorUsuario aqui — a validação AUTORITATIVA (que sempre tem o
    // passageiro) acontece de novo em create()/finalizar().
    cupomCodigo?: string; passageiroId?: string;
    // RN-078 — cotação de agendamento: preço (inclusive a dinâmica) calculado
    // para o horário agendado, e as regras do agendamento conferidas já aqui.
    agendadoPara?: Date | null;
  }) {
    assertParadasDentroDoLimite(params.paradas);
    if (params.agendadoPara) await this.assertAgendavel(params.tenantId, params.categoriaId ?? null, params.agendadoPara);
    const pontos = [
      { lat: params.origemLat, lng: params.origemLng },
      ...(params.paradas ?? []),
      { lat: params.destinoLat, lng: params.destinoLng },
    ];
    const rota = this.rotaEstimativa
      ? await this.rotaEstimativa.calcular(params.tenantId, pontos)
      : estimativaLinhaReta(pontos);
    const { distanciaKm, tempoMin, fonteRota, polyline } = rota;

    // CAT-03 — mesmo na estimativa: só aceita uma categoria que exista, seja
    // do tenant informado e esteja ativa; caso contrário estima sem categoria
    // (não vaza precificação de outra franquia via categoriaId forjado).
    let categoriaIdValida: string | null = null;
    let categoriaValida: ServiceCategory | null = null;
    if (params.categoriaId) {
      const cat = await this.serviceCategoriesRepository.findOne({
        where: { id: params.categoriaId, tenantId: params.tenantId, active: true },
      });
      if (!cat) throw new BadRequestException('Categoria de corrida inválida para esta operação.');
      categoriaIdValida = cat.id;
      categoriaValida = cat;
    }

    // RN-043 / P0-13 — cobertura obrigatória JÁ na estimativa: antes só o
    // create checava as cercas, e o passageiro via preço (e escolhia
    // pagamento) para um embarque que a franquia não atende. Mesmas regras
    // de embarque/desembarque das cercas do create, para nunca cotar o que o
    // create recusaria.
    const origemPt = geoPonto(params.origemLat, params.origemLng);
    const cobertura = await this.geofenceRulesService.assertCobertura(params.tenantId, origemPt);
    await this.geofenceRulesService.assertPermitido(params.tenantId, categoriaIdValida, origemPt, 'permitirEmbarque');
    await this.geofenceRulesService.assertPermitido(params.tenantId, categoriaIdValida, geoPonto(params.destinoLat, params.destinoLng), 'permitirDesembarque');
    await this.assertDestinoDaCategoria(params.tenantId, categoriaValida, geoPonto(params.destinoLat, params.destinoLng));

    const { categoria, servicosSolicitados, tarifaBase, totalServicos, taxasAdicionais, total, acrescimoPercentual, acrescimoFixo } =
      // F2-05 — origem/destino entram no motor: sem eles a regra dinâmica
      // GEOGRÁFICA (escopo por raio/cerca) nunca casava na estimativa e o
      // passageiro via um preço menor que o do fechamento.
      await this.calcularTarifaPorDistancia(params.tenantId, distanciaKm, tempoMin, categoriaIdValida, params.serviceOptionIds, params.agendadoPara ?? new Date(), {
        origem: { lat: params.origemLat, lng: params.origemLng },
        destino: { lat: params.destinoLat, lng: params.destinoLng },
      });

    // Cupom — o desconto incide sobre a tarifa (tarifaBase+dinâmica+
    // serviços), nunca sobre taxasAdicionais (pedágio/espera são repasses,
    // não faz sentido "20% off" incidir sobre eles). Cupom inválido/expirado
    // aqui NUNCA lança — é só uma pré-visualização; `total` cai pro valor
    // cheio e `cupomMensagem` explica o motivo pro app mostrar.
    let descontoCupom = 0;
    let cupomMensagem: string | null = null;
    let totalComDesconto = total;
    if (params.cupomCodigo) {
      const validacao = await this.cuponsService.validarParaCorrida({
        codigo: params.cupomCodigo, tenantId: params.tenantId, categoriaId: categoriaIdValida,
        passageiroId: params.passageiroId, valorCorrida: total,
      });
      cupomMensagem = validacao.mensagem;
      if (validacao.valido) {
        descontoCupom = validacao.desconto;
        totalComDesconto = +Math.max(0, total - descontoCupom).toFixed(2);
      }
    }

    // C-07 (hardening): nunca serializa a entidade ServiceCategory inteira na
    // resposta pública da estimativa (baseFare/pricePerKm/taxas/flags internas/
    // deletedAt vazavam). O cálculo já vem pronto em tarifaBase/total; a tela
    // só precisa do rótulo da categoria — mesmo DTO enxuto de getOfertaPendente.
    // RN-078 — `allowsScheduling` diz ao app se oferece "Agendar para depois".
    const categoriaResumo = categoria
      ? { id: categoria.id, name: categoria.name, iconUrl: categoria.iconUrl ?? null, allowsScheduling: !!categoria.allowsScheduling }
      : null;

    return {
      distanciaKm, tempoMin, categoria: categoriaResumo, servicosSolicitados,
      tarifaBase, totalServicos, taxasAdicionais, acrescimoPercentual, acrescimoFixo,
      total: totalComDesconto,
      descontoCupom, cupomMensagem,
      // RN-042 — de onde vieram distância/tempo; a polyline (rota real, já
      // com as paradas) é a MESMA rota usada no preço (COMP-F2-01).
      fonteRota, polyline,
      // RN-043 — 'DENTRO' ou 'NAO_CONFIGURADA' (fora = 422 acima).
      cobertura,
    };
  }

  /**
   * COMP-F2-02 — categoria sem "Permitir Corridas Intermunicipais" só leva até
   * onde a franquia atende: com área de atendimento desenhada (RN-043), destino
   * fora dela = 409 CATEGORIA_SO_URBANA (na estimativa e no create; no lote
   * vira indisponibilidade só desta categoria). Sem área
   * configurada não há como saber o limite — nada a validar (a resposta da
   * estimativa já declara cobertura NAO_CONFIGURADA).
   */
  private async assertDestinoDaCategoria(tenantId: string, categoria: ServiceCategory | null, destino: { lat: number; lng: number } | null): Promise<void> {
    if (!categoria || categoria.allowsIntercity || !destino) return;
    if (await this.geofenceRulesService.cobertura(tenantId, destino) !== 'FORA') return;
    throw new ConflictException({
      code: 'CATEGORIA_SO_URBANA',
      message: `A categoria "${categoria.name}" não faz corridas para fora da área atendida. Escolha um destino dentro da cidade ou outra categoria.`,
    });
  }

  /**
   * F2-07 — tempo de chegada do motorista mais próximo de cada categoria
   * (lista de categorias do app). Prévia: falha na consulta nunca derruba a
   * estimativa, só deixa o ETA vazio.
   */
  async etaMotoristaPorCategoria(tenantId: string, origem: { lat: number; lng: number }, categoriaIds: string[]): Promise<Map<string, EtaMotorista | null>> {
    try {
      const ocupados = await this.motoristasOcupados(tenantId);
      const distancias = await this.dispatchService.motoristaMaisProximoPorCategoria({
        tenantId, origemLat: origem.lat, origemLng: origem.lng, categoriaIds, ocupados,
      });
      return new Map(categoriaIds.map((id) => [id, etaChegadaMotorista(distancias.get(id))]));
    } catch (err) {
      this.logger.warn(`ETA por categoria indisponível (tenant ${tenantId}): ${(err as Error).message}`);
      return new Map(categoriaIds.map((id) => [id, null]));
    }
  }

  /**
   * RN-078 — o passageiro só agenda categoria com `allowsScheduling`, dentro da
   * antecedência mínima/máxima da franquia (CORRIDAS_CONFIG). Erros com
   * `code`: CATEGORIA_OBRIGATORIA_AGENDAMENTO, CATEGORIA_NAO_AGENDAVEL,
   * AGENDAMENTO_ANTECEDENCIA.
   */
  async assertAgendavel(tenantId: string, categoriaId: string | null, agendadoPara: Date, agora = new Date()): Promise<ServiceCategory> {
    if (!categoriaId) {
      throw new BadRequestException({ message: 'Escolha a categoria para agendar a corrida.', code: 'CATEGORIA_OBRIGATORIA_AGENDAMENTO' });
    }
    const categoria = await this.serviceCategoriesRepository.findOne({ where: { id: categoriaId, tenantId, active: true } });
    if (!categoria) throw new BadRequestException('Categoria de corrida inválida para esta operação.');
    if (!categoria.allowsScheduling) {
      throw new BadRequestException({ message: `A categoria "${categoria.name}" não aceita agendamento.`, code: 'CATEGORIA_NAO_AGENDAVEL' });
    }
    const settings = await this.settingsService.findAll(tenantId);
    assertAntecedencia(agendadoPara, agora, lerConfigAgendamento(settings[CORRIDAS_CONFIG_SETTINGS_KEY]));
    return categoria;
  }

  // Split 2 — Card de Oferta de Corrida. Monta o RideOfferDto completo pro
  // motorista logado (resolvido pelo userId do JWT — mesmo padrão de
  // MotoristasService.listServiceOptions). Retorna null quando não há oferta
  // pendente (estado normal, não erro): motorista sem conta vinculada, sem
  // corrida te convocando, ou oferta já expirada (tempoAceiteSeg do tenant).
  async getOfertaPendente(userId: string): Promise<RideOfferDto | null> {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) return null;

    // RN-054 — motorista em corrida (OCUPADO_STATUSES) não vê oferta nova,
    // mesmo que tenha sido convocado antes de aceitar a atual.
    const emCorrida = await this.corridasRepository.findOne({
      where: { motoristaId: motorista.id, status: In(OCUPADO_STATUSES) }, select: { id: true },
    });
    if (emCorrida) return null;

    const corrida = await this.corridasRepository
      .createQueryBuilder('c')
      .where('c.tenant_id = :tenantId', { tenantId: motorista.tenantId })
      .andWhere('c.status IN (:...status)', { status: [CorridaStatus.BUSCANDO_MOTORISTA] })
      .andWhere('c.motoristas_convocados @> :convocado::jsonb', { convocado: JSON.stringify([motorista.id]) })
      .orderBy('c.created_at', 'ASC')
      .getOne();
    if (!corrida) return null;

    // Mesma regra de janela do reforço em aceitar() — elapsed calculado no
    // Postgres, nunca corrida.createdAt (TypeORM) vs Date.now(). expiresAt no
    // DTO é derivado do mesmo par (now - elapsed + janela) pro app exibir o
    // contador; some da tela exatamente quando o backend passa a recusar.
    // P0-08 / RN-053 — timer da oferta deste motorista (limitado pelo fim da
    // janela da busca).
    const oferta = await this.restanteOfertaSeg(corrida, motorista.id);
    if (!oferta || oferta.restanteSeg < 0) return null;
    const { tempoAceiteSeg } = oferta;
    const expiresAt = new Date(Date.now() + oferta.restanteSeg * 1000);

    const [passageiro, veiculoAtivo, categoriasDisponiveis] = await Promise.all([
      this.passageirosRepository.findOne({ where: { id: corrida.passageiroId } }),
      this.veiculosRepository.findOne({ where: { motoristaId: motorista.id, status: VeiculoStatus.ATIVO } }),
      this.serviceCategoriesRepository.find({ where: { tenantId: corrida.tenantId, active: true }, order: { name: 'ASC' } }),
    ]);
    if (!passageiro) throw new NotFoundException('Passageiro da corrida não encontrado');

    const {
      categoria, servicosSolicitados, posicaoMotorista,
      distanciaEmbarqueKm, tempoEmbarqueMin, distanciaCorridaKm, tempoCorridaMin,
      tarifaBase, totalServicos, taxasAdicionais, total,
    } = await this.calcularCorridaFinanceiro(corrida, motorista.id);

    // Mini mapa da oferta (app mobile) — "Urbana" é o default honesto pra
    // categorias sem os flags reais abaixo marcados (a grande maioria hoje);
    // só sobe pra Intermunicipal/Interestadual quando a categoria realmente
    // permite isso (ServiceCategory.allowsIntercity/allowsInterstate, já
    // cadastrado pela franquia — não é um dado novo/inventado).
    const tipoCorrida: RideOfferDto['tipoCorrida'] = categoria?.allowsInterstate
      ? 'INTERESTADUAL'
      : categoria?.allowsIntercity
        ? 'INTERMUNICIPAL'
        : 'URBANA';

    // Ganho real do motorista (estimativa pré-corrida) — mesmo cálculo do
    // fechamento, pela MODALIDADE que ESTE motorista escolheu (billingPlanId).
    const { valorMotorista, comissaoPlataforma } = await this.billingPlansService.calculateCommissionForDriver(corrida.tenantId, motorista.id, total);

    const badges: RideOfferDto['passageiro']['badges'] = [];
    if (passageiro.totalRides === 0) badges.push('PRIMEIRA_CORRIDA');
    else if (passageiro.totalRides >= CLIENTE_FREQUENTE_MIN_CORRIDAS) badges.push('CLIENTE_FREQUENTE');

    return {
      corridaId: corrida.id,
      tenantId: corrida.tenantId,
      motoristaId: motorista.id,
      veiculoId: veiculoAtivo?.id ?? null,
      expiresAt: expiresAt.toISOString(),
      tempoAceiteSeg,
      passageiro: {
        id: passageiro.id,
        name: passageiro.name,
        fotoUrl: passageiro.profilePhotoUrl ?? null,
        rating: Number(passageiro.rating),
        totalRides: passageiro.totalRides,
        badges,
      },
      categoria: categoria
        ? { id: categoria.id, name: categoria.name, iconUrl: categoria.iconUrl ?? null }
        : { id: '', name: 'Não especificada', iconUrl: null },
      categoriasDisponiveis: categoriasDisponiveis.map((c) => ({ id: c.id, name: c.name, iconUrl: c.iconUrl ?? null })),
      servicos: servicosSolicitados.map((s) => ({
        id: s.id,
        nome: s.nome,
        icone: s.icone,
        // Gate de Correção (Achado 2) — valor real do tipo de precificação
        // (antes: sempre o `valor` cru, como se fosse FIXO).
        valorAdicional: calcularValorServicoPersonalizado(s, { tarifaBase, distanceKm: distanciaCorridaKm, timeMin: tempoCorridaMin }),
      })),
      // Missão Enterprise Gold Final (achado M) — o app do motorista precisa
      // saber ANTES de tentar aceitar que vai precisar mandar
      // `confirmarServicos: true` no PATCH .../aceitar (aceitar() já exige
      // isso quando algum serviço anexado tem exigirConfirmacaoMotorista;
      // sem este flag, a única forma de descobrir era um 400 depois de tocar
      // em "Aceitar", sem nenhuma tela pra resolver isso).
      requerConfirmacaoServicos: servicosSolicitados.some((s) => servicoExigeConfirmacaoMotorista(s)),
      origemEndereco: corrida.origemEndereco,
      origemLat: corrida.origemLat ?? null,
      origemLng: corrida.origemLng ?? null,
      destinoEndereco: corrida.destinoEndereco,
      destinoLat: corrida.destinoLat ?? null,
      destinoLng: corrida.destinoLng ?? null,
      // Posição real do motorista (mesma fonte já usada pra calcular
      // distanciaEmbarqueKm acima) — só pro mini mapa da oferta plotar
      // motorista→embarque; null quando ele ainda não mandou nenhum ping de
      // localização (GPS desligado/sem permissão).
      motoristaLat: posicaoMotorista ? Number(posicaoMotorista.lat) : null,
      motoristaLng: posicaoMotorista ? Number(posicaoMotorista.lng) : null,
      paradas: (corrida.paradas ?? []).map((p) => ({ endereco: p.endereco })),
      observacao: corrida.observacaoPassageiro ?? null,
      formaPagamento: corrida.pagamentoMetodo ?? null,
      tipoCorrida,
      metricas: {
        distanciaEmbarqueKm,
        tempoEmbarqueMin,
        distanciaCorridaKm,
        tempoCorridaMin,
        distanciaTotalKm: +(distanciaEmbarqueKm + distanciaCorridaKm).toFixed(1),
        tempoTotalMin: tempoEmbarqueMin + tempoCorridaMin,
      },
      financeiro: { tarifaBase, servicosPersonalizados: totalServicos, taxasAdicionais, total },
      ganhoMotorista: { valorMotorista, comissaoPlataforma },
    };
  }

  // Card 02 — Corrida Aceita. Monta o RideAcceptedDto pro motorista logado —
  // mesmo padrão de getOfertaPendente, mas pra corrida já aceita por ELE
  // (nunca outro motorista: filtra por motoristaId, não só tenant). Retorna
  // null sem corrida ativa (estado normal — motorista Online sem corrida em
  // andamento). Estados 02–08: cobre MOTORISTA_ACEITO/A_CAMINHO/CHEGOU e
  // também EM_ANDAMENTO (Estados 06–08 — corrida em andamento até a
  // finalização) — o app decide qual card renderizar combinando `status` com
  // arrivedAt/waitingStartedAt/destinoReadyAt.
  async getCorridaAceita(userId: string): Promise<RideAcceptedDto | null> {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) return null;

    const corrida = await this.corridasRepository.findOne({
      where: {
        motoristaId: motorista.id,
        status: In([
          CorridaStatus.MOTORISTA_ACEITO, CorridaStatus.MOTORISTA_A_CAMINHO,
          CorridaStatus.MOTORISTA_CHEGOU, CorridaStatus.EM_ANDAMENTO,
        ]),
      },
      order: { aceitoAt: 'DESC' },
    });
    if (!corrida) return null;

    const passageiro = await this.passageirosRepository.findOne({ where: { id: corrida.passageiroId } });
    if (!passageiro) throw new NotFoundException('Passageiro da corrida não encontrado');

    const {
      categoria, servicosSolicitados, distanciaEmbarqueKm, tempoEmbarqueMin, distanciaCorridaKm, tempoCorridaMin,
      tarifaBase, totalServicos, taxasAdicionais, total,
    } = await this.calcularCorridaFinanceiro(corrida, motorista.id);
    const cfgCorridas = await this.getConfiguracoesCorridas(corrida.tenantId);
    const { tempoCardAceitoSegundos } = cfgCorridas;
    // RN-057 — a tolerância que o servidor aplica ao no-show (categoria →
    // tenant), para o contador do app liberar o botão no mesmo instante.
    const regraEspera = await this.regraEspera(corrida, cfgCorridas);
    const tempoEsperaGratuitoMinutos = regraEspera.toleranciaMin;

    return {
      corridaId: corrida.id,
      tenantId: corrida.tenantId,
      motoristaId: motorista.id,
      status: corrida.status,
      aceitoAt: corrida.aceitoAt.toISOString(),
      arrivedAt: corrida.arrivedAt ? corrida.arrivedAt.toISOString() : null,
      waitingStartedAt: corrida.waitingStartedAt ? corrida.waitingStartedAt.toISOString() : null,
      destinoReadyAt: corrida.destinoReadyAt ? corrida.destinoReadyAt.toISOString() : null,
      tempoEsperaGratuitoMinutos,
      espera: { ...regraEspera, taxaEspera: corrida.taxaEspera != null ? Number(corrida.taxaEspera) : null },
      tempoCardAceitoSegundos,
      passageiro: {
        id: passageiro.id,
        name: passageiro.name,
        fotoUrl: passageiro.profilePhotoUrl ?? null,
        rating: Number(passageiro.rating),
        totalRides: passageiro.totalRides,
      },
      // RN-061 — o telefone real do passageiro não vai mais ao app do
      // motorista: contato pelo chat (F5-05) ou ligação mascarada (proxy).
      ligacaoMascaradaDisponivel: this.voiceProxy?.disponivel(corrida.tenantId) ?? false,
      categoria: categoria
        ? { id: categoria.id, name: categoria.name, iconUrl: categoria.iconUrl ?? null }
        : { id: '', name: 'Não especificada', iconUrl: null },
      servicos: servicosSolicitados.map((s) => ({
        id: s.id,
        nome: s.nome,
        icone: s.icone,
        valorAdicional: calcularValorServicoPersonalizado(s, { tarifaBase, distanceKm: distanciaCorridaKm, timeMin: tempoCorridaMin }),
      })),
      origemEndereco: corrida.origemEndereco,
      origemLat: corrida.origemLat != null ? Number(corrida.origemLat) : null,
      origemLng: corrida.origemLng != null ? Number(corrida.origemLng) : null,
      destinoEndereco: corrida.destinoEndereco,
      destinoLat: corrida.destinoLat != null ? Number(corrida.destinoLat) : null,
      destinoLng: corrida.destinoLng != null ? Number(corrida.destinoLng) : null,
      paradas: (corrida.paradas ?? []).map((p) => ({
        endereco: p.endereco,
        lat: p.lat ?? null,
        lng: p.lng ?? null,
        chegadaAt: p.chegadaAt ?? null,
        concluidaAt: p.concluidaAt ?? null,
      })),
      metricas: { distanciaEmbarqueKm, tempoEmbarqueMin, distanciaCorridaKm, tempoCorridaMin },
      financeiro: { tarifaBase, servicosPersonalizados: totalServicos, taxasAdicionais, total },
      // P0-20 — só QUAIS confirmações o embarque exige (o app mostra o campo
      // pra digitar); o valor fica com o passageiro.
      embarque: { exigePin: !!corrida.exigePinEmbarque, exigeCodigo: !!corrida.exigeCodigoEmbarque },
    };
  }

  // RideActiveScreen (app passageiro) — GET /corridas/:id/motorista. Espelha
  // getCorridaAceita() acima na direção contrária: resolve o passageiro pelo
  // JWT (nunca confia em passageiroId vindo do cliente), confirma que a
  // corrida pedida é dele mesmo, e devolve só os campos seguros do
  // motorista/veículo (nunca CNH, endereço, documentos). Reaproveita
  // calcularCorridaFinanceiro — mesma fórmula real usada no card do
  // motorista, nunca um valor recalculado à parte.
  async getCorridaComoPassageiro(corridaId: string, userId: string): Promise<RidePassengerViewDto> {
    const passageiro = await this.passageirosRepository.findOne({ where: { userId } });
    if (!passageiro) throw new ForbiddenException('Usuário autenticado não corresponde a um passageiro');

    const corrida = await this.corridasRepository.findOne({ where: { id: corridaId } });
    if (!corrida) throw new NotFoundException('Corrida não encontrada');
    if (corrida.passageiroId !== passageiro.id) {
      throw new ForbiddenException('Esta corrida não pertence ao passageiro autenticado');
    }
    if (!corrida.motoristaId) {
      throw new BadRequestException('Corrida ainda não tem motorista atribuído');
    }

    const [motorista, veiculo] = await Promise.all([
      this.motoristasRepository.findOne({ where: { id: corrida.motoristaId } }),
      corrida.veiculoId ? this.veiculosRepository.findOne({ where: { id: corrida.veiculoId } }) : Promise.resolve(null),
    ]);
    if (!motorista) throw new NotFoundException('Motorista da corrida não encontrado');

    const { categoria, servicosSolicitados, distanciaCorridaKm, tempoCorridaMin, tarifaBase, totalServicos, taxasAdicionais, total } =
      await this.calcularCorridaFinanceiro(corrida, motorista.id);
    const regraEspera = await this.regraEspera(corrida);

    return {
      espera: { ...regraEspera, taxaEspera: corrida.taxaEspera != null ? Number(corrida.taxaEspera) : null },
      corridaId: corrida.id,
      tenantId: corrida.tenantId,
      status: corrida.status,
      aceitoAt: corrida.aceitoAt ? corrida.aceitoAt.toISOString() : null,
      arrivedAt: corrida.arrivedAt ? corrida.arrivedAt.toISOString() : null,
      waitingStartedAt: corrida.waitingStartedAt ? corrida.waitingStartedAt.toISOString() : null,
      destinoReadyAt: corrida.destinoReadyAt ? corrida.destinoReadyAt.toISOString() : null,
      motorista: {
        id: motorista.id,
        name: motorista.name,
        fotoUrl: motorista.profilePhotoUrl ?? null,
        rating: Number(motorista.rating),
        totalRides: motorista.totalRides,
      },
      // RN-061 — idem na direção contrária: sem o telefone real do motorista.
      ligacaoMascaradaDisponivel: this.voiceProxy?.disponivel(corrida.tenantId) ?? false,
      veiculo: veiculo ? {
        id: veiculo.id, marca: veiculo.marca, modelo: veiculo.modelo, cor: veiculo.cor, placa: veiculo.placa,
        fotoUrl: veiculo.fotoUrl ?? null,
      } : null,
      categoria: categoria
        ? { id: categoria.id, name: categoria.name, iconUrl: categoria.iconUrl ?? null }
        : { id: '', name: 'Não especificada', iconUrl: null },
      servicos: servicosSolicitados.map((s) => ({
        id: s.id,
        nome: s.nome,
        icone: s.icone,
        valorAdicional: calcularValorServicoPersonalizado(s, { tarifaBase, distanceKm: distanciaCorridaKm, timeMin: tempoCorridaMin }),
      })),
      origemEndereco: corrida.origemEndereco,
      origemLat: corrida.origemLat != null ? Number(corrida.origemLat) : null,
      origemLng: corrida.origemLng != null ? Number(corrida.origemLng) : null,
      destinoEndereco: corrida.destinoEndereco,
      destinoLat: corrida.destinoLat != null ? Number(corrida.destinoLat) : null,
      destinoLng: corrida.destinoLng != null ? Number(corrida.destinoLng) : null,
      paradas: (corrida.paradas ?? []).map((p) => ({
        endereco: p.endereco,
        lat: p.lat ?? null,
        lng: p.lng ?? null,
        chegadaAt: p.chegadaAt ?? null,
        concluidaAt: p.concluidaAt ?? null,
      })),
      financeiro: { tarifaBase, servicosPersonalizados: totalServicos, taxasAdicionais, total },
      // P0-20 / RN-060 — o passageiro é o ÚNICO que vê o PIN/código; some
      // depois do embarque (não serve pra mais nada e não deve ficar exposto).
      embarque: embarqueParaPassageiro(corrida),
    };
  }

  // Card 02 — Mensagem Rápida pré-definida, unidirecional (motorista →
  // passageiro). O comentário da migration CreateCorridaMensagens ("o
  // Passageiro ainda não tem app") é histórico: o app do passageiro existe e
  // conversa pelo chat da corrida (F5-05, `ride.chat`); esta mensagem sai por
  // `ride.driver_message`, que ele não exibe. Só o motorista da própria corrida pode enviar (ForbiddenException senão,
  // mesma checagem de posse já usada nas outras ações pós-aceite do card).
  async enviarMensagemRapida(corridaId: string, userId: string, texto: CorridaMensagemTexto): Promise<CorridaMensagem> {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');

    const corrida = await this.findOne(corridaId);
    if (corrida.motoristaId !== motorista.id) {
      throw new ForbiddenException('Apenas o motorista da corrida pode enviar mensagens');
    }

    const mensagem = await this.corridaMensagensRepository.save(
      this.corridaMensagensRepository.create({ corridaId, motoristaId: motorista.id, texto }),
    );

    this.eventsGateway.broadcastToRide(corridaId, 'ride.driver_message', {
      corridaId, motoristaId: motorista.id, texto, label: CORRIDA_MENSAGEM_LABEL[texto],
    });

    return mensagem;
  }

  // Split 2 — "Recusar" no card não é a mesma coisa que cancelar() a corrida:
  // em OFERTA_ABERTA vários motoristas são convocados ao mesmo tempo, recusar
  // só remove ESTE motorista da lista de convocados — os demais continuam
  // podendo aceitar. Gate Enterprise: a recusa é registrada em
  // `motoristasRecusaram` (a busca nunca reconvoca quem recusou).
  //
  // P1-02 / EST-05 / RN-053 — a recusa agora é um UPDATE único e condicional
  // (só em BUSCANDO_MOTORISTA e só se o motorista ainda estiver convocado):
  // antes era leitura + escrita da lista inteira, sem guarda de status — uma
  // recusa concorrente a um aceite/cancelamento sobrescrevia a lista e podia
  // devolver a corrida já aceita a SOLICITADA (corrida órfã). A corrida nunca
  // mais volta para SOLICITADA (EST-02): segue em BUSCANDO_MOTORISTA e passa
  // na hora ao próximo elegível; quem recusou nunca é reconvocado nesta busca.
  async recusar(id: string, motoristaId: string): Promise<Corrida> {
    const atual = await this.findOne(id);
    const rows: unknown = await this.corridasRepository.manager.query(
      `UPDATE corridas
          SET motoristas_convocados = motoristas_convocados - $2::text,
              motoristas_recusaram = (
                SELECT COALESCE(jsonb_agg(DISTINCT v), '[]'::jsonb)
                  FROM jsonb_array_elements_text(COALESCE(motoristas_recusaram, '[]'::jsonb) || jsonb_build_array($2::text)) AS v
              ),
              updated_at = now()
        WHERE id = $1
          AND status = $3
          AND COALESCE(motoristas_convocados, '[]'::jsonb) @> jsonb_build_array($2::text)
        RETURNING id`,
      [id, motoristaId, CorridaStatus.BUSCANDO_MOTORISTA],
    );
    if (!this.linhasAfetadas(rows)) {
      const corrida = await this.findOne(id);
      if (corrida.status !== CorridaStatus.BUSCANDO_MOTORISTA) {
        throw new BadRequestException('Corrida não está mais em busca de motorista — nada para recusar');
      }
      throw new BadRequestException('Motorista não está convocado para esta corrida');
    }
    // Repasse imediato (reencaminharRecusadas, padrão ligado): roda um passo
    // da busca agora, sem esperar o próximo tick. Não reagenda — a cadeia de
    // follow-up que já existe continua dona dos ticks (o próximo dela é
    // sempre anterior ao vencimento da oferta nova).
    const gerais = await this.dispatchService.getGerais(atual.tenantId).catch(() => null);
    if (gerais?.reencaminharRecusadas !== false) {
      // Mesmo achado do iniciarDespacho: o repasse nasce no request do motorista
      // que recusou, e no contexto de posse dele o próximo elegível é invisível.
      await executarComoTenant(atual.tenantId, 'despacho-repasse', () => this.processarDispatchFollowUp(id, { reagendar: false }))
        .catch((err) => this.logger.warn(`Repasse imediato após recusa falhou (corrida ${id}): ${(err as Error).message}`));
    }
    return this.findOne(id);
  }

  // `manager.query` de UPDATE ... RETURNING devolve [linhas, contagem] no pg.
  private linhasAfetadas(resultado: unknown): number {
    if (Array.isArray(resultado) && Array.isArray(resultado[0])) return resultado[0].length;
    return Array.isArray(resultado) ? resultado.length : 0;
  }

  // Wrapper pro controller: resolve o Motorista a partir do userId do JWT
  // (mesmo padrão de getOfertaPendente) antes de aplicar recusar().
  async recusarComoMotorista(corridaId: string, userId: string): Promise<Corrida> {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
    return this.recusar(corridaId, motorista.id);
  }

  // Estado 10 — Avaliação do Passageiro pelo motorista: F7-05 moveu para
  // RatingsService.create (target=PASSENGER), fonte única da nota — o
  // controller chama direto (PATCH /corridas/:id/avaliar).

  // Painel Master — timeline completa do ciclo operacional (Estado por
  // Estado), consumida por VisualizarCorridaModal (ver recomendação da
  // auditoria: sem componente novo no sidebar, só um bloco a mais no modal
  // já existente).
  async listarEventos(id: string, requester: RequestingUser & { sub?: string }) {
    await this.assertCorridaVisivelPor(id, requester); // P-06: posse p/ passageiro/motorista, tenant p/ admin
    return this.rideEventsService.listByRide(id);
  }

  // GATE IA & INSIGHTS v2 (§1/§2/§11) — achado real de escalabilidade/correção:
  // `useOperacionalInsights` (IA & Insights) computava demanda-por-hora, demanda-
  // por-endereço, corridas-por-dia e tempo-médio-de-aceite no NAVEGADOR a partir
  // de `GET /corridas?limit=500` (as 500 mais recentes, `ORDER BY created_at DESC`).
  // Numa franquia com mais de ~70 corridas/dia isso já não cobre nem os últimos
  // 7 dias — "Corridas por Dia (últimos 7 dias)" e "Horário de Pico" ficavam
  // silenciosamente incorretos, sem nenhum aviso, exatamente o tipo de "cálculo
  // incorreto para grandes franquias" que a auditoria pede pra caçar. As 4
  // agregações abaixo são calculadas em SQL, sem cap de linhas, mesmo padrão já
  // usado em getHeatmapData (GROUP BY, não fetch-then-reduce no client). Bônus:
  // isso também corrige um desvio de fuso que o cálculo no navegador tinha —
  // `created_at` é `timestamp without time zone` gravado com a sessão do
  // Postgres em America/Sao_Paulo (já é hora local, sem tzinfo — ver comentário
  // de tempoDoDespacho acima), mas o driver pg devolve esse valor pro
  // Node como se fosse UTC; o navegador então reconvertia pra local e
  // subtraía ~3h que não deveriam ser subtraídas. `EXTRACT`/`TO_CHAR` direto
  // no Postgres, sem cruzar essa fronteira, evita o desvio.
  async getStats(tenantId?: string) {
    const query = this.corridasRepository.createQueryBuilder('c');
    if (tenantId) query.andWhere('c.tenant_id = :tenantId', { tenantId });

    const [total, emAndamento, finalizadas, canceladas] = await Promise.all([
      query.getCount(),
      query.clone().andWhere('c.status = :s', { s: CorridaStatus.EM_ANDAMENTO }).getCount(),
      query.clone().andWhere('c.status = :s', { s: CorridaStatus.FINALIZADA }).getCount(),
      query.clone().andWhere('c.status = :s', { s: CorridaStatus.CANCELADA }).getCount(),
    ]);

    const receitaResult = await query
      .clone()
      .andWhere('c.status = :s', { s: CorridaStatus.FINALIZADA })
      .select('SUM(c.valor_total)', 'total')
      .getRawOne();

    const [demandaPorHoraRaw, demandaPorEnderecoRaw, corridasPorDiaRaw, aceiteRaw] = await Promise.all([
      query.clone()
        .select('EXTRACT(HOUR FROM c.created_at)', 'hora')
        .addSelect('COUNT(*)', 'total')
        .groupBy('hora')
        .orderBy('hora', 'ASC')
        .getRawMany(),
      query.clone()
        .andWhere("c.origem_endereco IS NOT NULL AND c.origem_endereco <> ''")
        .select('c.origem_endereco', 'endereco')
        .addSelect('COUNT(*)', 'total')
        .groupBy('c.origem_endereco')
        .orderBy('total', 'DESC')
        .limit(8)
        .getRawMany(),
      query.clone()
        .andWhere("c.created_at >= now() - interval '6 days'")
        .select("TO_CHAR(c.created_at, 'DD/MM')", 'dia')
        .addSelect('DATE(c.created_at)', 'data')
        .addSelect('COUNT(*)', 'total')
        .groupBy("TO_CHAR(c.created_at, 'DD/MM'), DATE(c.created_at)")
        .orderBy('DATE(c.created_at)', 'ASC')
        .getRawMany(),
      query.clone()
        .andWhere('c.aceito_at IS NOT NULL')
        .select('AVG(EXTRACT(EPOCH FROM (c.aceito_at - c.created_at)) / 60)', 'minutos')
        .getRawOne(),
    ]);

    // Preenche os 7 dias mesmo sem corrida nenhuma (dia com 0 precisa aparecer
    // no gráfico) — o mesmo esqueleto que o frontend antigo montava, só que
    // agora combinado com contagem real vinda do SQL, não de um array capado.
    const porDiaMapa = new Map<string, number>();
    const hoje = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(hoje); d.setDate(hoje.getDate() - i);
      porDiaMapa.set(d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), 0);
    }
    for (const r of corridasPorDiaRaw) {
      if (porDiaMapa.has(r.dia)) porDiaMapa.set(r.dia, Number(r.total));
    }

    return {
      total,
      emAndamento,
      finalizadas,
      canceladas,
      receitaTotal: parseFloat(receitaResult?.total || '0'),
      demandaPorHora: demandaPorHoraRaw.map((r) => ({ label: String(Number(r.hora)), value: Number(r.total) })),
      demandaPorEndereco: demandaPorEnderecoRaw.map((r) => ({ label: r.endereco, value: Number(r.total) })),
      corridasPorDia: Array.from(porDiaMapa.entries()).map(([label, value]) => ({ label, value })),
      tempoMedioAceiteMin: aceiteRaw?.minutos != null ? Number(aceiteRaw.minutos) : null,
    };
  }

  // GATE IA & INSIGHTS v2 (§1/§2/§11) — "Maior Taxa de Cancelamento" (Insights
  // de Motoristas) reduzia `GET /corridas?limit=500` no navegador pra montar o
  // ranking por motorista — numa franquia grande, 500 corridas recentes podem
  // pertencer a poucos motoristas de plantão no momento, distorcendo (ou
  // simplesmente não incluindo) o motorista com pior taxa real. Agregado em
  // SQL: `JOIN` com `motoristas` já é seguro contra ciclo de módulo porque
  // `CorridasModule` já importa `MotoristasModule` (o injeta only pra achar o
  // nome/id, não expõe nada além do que já é público em Insights de Motoristas).
  async getMotoristasRanking(tenantId?: string) {
    const query = this.corridasRepository
      .createQueryBuilder('c')
      .innerJoin(Motorista, 'm', 'm.id = c.motorista_id')
      .where('c.motorista_id IS NOT NULL')
      .andWhere('m.deleted_at IS NULL');
    if (tenantId) query.andWhere('c.tenant_id = :tenantId', { tenantId });

    const raw = await query
      .select('c.motorista_id', 'motoristaId')
      .addSelect('m.name', 'nome')
      .addSelect('COUNT(*)', 'total')
      .addSelect("COUNT(*) FILTER (WHERE c.cancelamento_motivo = 'MOTORISTA_CANCELOU')", 'canceladas')
      .groupBy('c.motorista_id, m.name')
      .having('COUNT(*) >= 3')
      .getRawMany();

    return raw
      .map((r) => ({ nome: r.nome, taxa: (Number(r.canceladas) / Number(r.total)) * 100 }))
      .sort((a, b) => b.taxa - a.taxa)
      .slice(0, 5);
  }

  // GATE IA & INSIGHTS v2 (§16 — Tendências) — série semanal real de volume +
  // cancelamento pros últimos N dias, com o total da janela ANTERIOR
  // equivalente pra calcular variação%. Tudo em SQL (GROUP BY semana), nada de
  // buscar corridas cruas e reduzir no navegador — mesmo princípio de
  // getStats/getHeatmapData.
  async getTendenciaOperacional(tenantId: string | undefined, dias: 30 | 90 | 180) {
    const build = (deslocDias: number) => {
      const q = this.corridasRepository.createQueryBuilder('c')
        .where(`c.created_at >= now() - interval '${deslocDias + dias} days'`)
        .andWhere(`c.created_at < now() - interval '${deslocDias} days'`);
      if (tenantId) q.andWhere('c.tenant_id = :tenantId', { tenantId });
      return q;
    };

    const [serieRaw, totalAtual, canceladasAtual, totalAnterior, canceladasAnterior] = await Promise.all([
      build(0).clone()
        .select("DATE_TRUNC('week', c.created_at)", 'semana')
        .addSelect('COUNT(*)', 'total')
        .groupBy('semana')
        .orderBy('semana', 'ASC')
        .getRawMany(),
      build(0).clone().getCount(),
      build(0).clone().andWhere("c.cancelamento_motivo IS NOT NULL").getCount(),
      build(dias).clone().getCount(),
      build(dias).clone().andWhere("c.cancelamento_motivo IS NOT NULL").getCount(),
    ]);

    const serie = serieRaw.map((r) => ({ data: new Date(r.semana).toISOString().slice(0, 10), valor: Number(r.total) }));
    const variacaoVolumePct = totalAnterior > 0 ? ((totalAtual - totalAnterior) / totalAnterior) * 100 : null;
    const taxaAtual = totalAtual > 0 ? (canceladasAtual / totalAtual) * 100 : 0;
    const taxaAnterior = totalAnterior > 0 ? (canceladasAnterior / totalAnterior) * 100 : 0;

    return {
      janelaDias: dias,
      serie,
      totalAtual,
      totalAnterior,
      variacaoVolumePct,
      taxaCancelamentoAtual: taxaAtual,
      variacaoCancelamentoPP: totalAnterior > 0 ? taxaAtual - taxaAnterior : null,
    };
  }

  // Gate Final Mapa de Calor — `getHeatmapData` (agregação ao vivo sobre a
  // tabela `corridas` inteira, com COUNT(DISTINCT) e amostra de 4000 pontos
  // crus) foi REMOVIDO. Toda leitura de mapa de calor da plataforma — Painel
  // Master, Central de Inteligência Urbana, app — passa pelo HeatmapService
  // Enterprise (`backend/src/heatmap`): snapshots agregados + cache + RBAC +
  // observabilidade, custo independente do volume de histórico.

  // "Status Operacional da Cidade" — indicador agregado (verde/amarelo/vermelho),
  // NUNCA posições de motoristas (GET /tracking/drivers/online é vetado pro DRIVER
  // de propósito — ver tracking.controller.ts). Heurística inicial (não calibrada
  // contra dado histórico real ainda): demanda = corridas pendentes ÷ motoristas
  // online; sem motorista online, qualquer corrida pendente já é "alto".
  async getStatusOperacional(user: RequestingUser, tenantIdParam?: string): Promise<{ nivel: 'baixo' | 'moderado' | 'alto'; motoristasOnline: number; corridasPendentes: number }> {
    const tenantId = readScopeOrDeny(user, tenantIdParam);
    const [onlineDrivers, corridasPendentes] = await Promise.all([
      this.trackingService.getDriversOnline(user, tenantId),
      // Matriz sem ?tenantId= → rede inteira (TypeORM 1.x lança erro com tenantId undefined no where).
      this.corridasRepository.count({ where: { ...(tenantId ? { tenantId } : {}), status: In([CorridaStatus.SOLICITADA, CorridaStatus.AGUARDANDO_PAGAMENTO, CorridaStatus.BUSCANDO_MOTORISTA]) } }),
    ]);
    const motoristasOnline = onlineDrivers.length;
    let nivel: 'baixo' | 'moderado' | 'alto';
    if (motoristasOnline === 0) {
      nivel = corridasPendentes > 0 ? 'alto' : 'baixo';
    } else {
      const demandaPorMotorista = corridasPendentes / motoristasOnline;
      nivel = demandaPorMotorista >= 0.6 ? 'alto' : demandaPorMotorista >= 0.25 ? 'moderado' : 'baixo';
    }
    return { nivel, motoristasOnline, corridasPendentes };
  }
}
