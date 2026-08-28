import { Injectable, Logger, NotFoundException, BadRequestException, ForbiddenException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Repository, SelectQueryBuilder } from 'typeorm';
import { Corrida, CorridaStatus, CancelamentoMotivo, PagamentoMetodo, PagamentoStatus } from './entities/corrida.entity';
import { CorridaMensagem, CorridaMensagemTexto, CORRIDA_MENSAGEM_LABEL } from './entities/corrida-mensagem.entity';
import { CreateCorridaDto } from './dto/create-corrida.dto';
import { UpdateCorridaDto } from './dto/update-corrida.dto';
import { RideOfferDto } from './dto/ride-offer.dto';
import { RideAcceptedDto } from './dto/ride-accepted.dto';
import { RidePassengerViewDto } from './dto/ride-passenger-view.dto';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { User } from '../users/entities/user.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Veiculo, VeiculoStatus } from '../veiculos/entities/veiculo.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { EmailService } from '../email/email.service';
import { PricingRulesService } from '../pricing-rules/pricing-rules.service';
import { BillingPlansService } from '../billing-plans/billing-plans.service';
import { TenantsService } from '../tenants/tenants.service';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { DispatchService } from '../dispatch/dispatch.service';
import { haversineKm } from '../common/utils/haversine.util';
import { DynamicFaresService } from '../dynamic-fares/dynamic-fares.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TrackingService } from '../tracking/tracking.service';
import { EventsGateway } from '../events/events.gateway';
import { RideEventsService } from '../ride-events/ride-events.service';
import { WalletsService } from '../wallets/wallets.service';
import { WalletOwnerType } from '../wallets/entities/wallet.entity';
import { TransactionType } from '../wallets/entities/wallet-transaction.entity';
import { OperationalRulesService } from '../operational-rules/operational-rules.service';
import { SettingsService } from '../settings/settings.service';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PaymentsService } from '../payments/payments.service';
import { PaymentMethod as GatewayPaymentMethod, PaymentStatus as GatewayPaymentStatus } from '../payments/entities/payment.entity';
import { MarketingService } from '../marketing/marketing.service';
import { Rating, RatingTarget } from '../ratings/entities/rating.entity';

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
};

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
export function scopedTenantId(requester: RequestingUser, tenantId?: string): string | undefined {
  return MASTER_ROLES.includes(requester.role) ? tenantId : (requester.tenantId ?? undefined);
}

function assertTenantAccess(resourceTenantId: string, requester: RequestingUser): void {
  if (MASTER_ROLES.includes(requester.role)) return;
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
  CorridaStatus.BUSCANDO_MOTORISTA,
  CorridaStatus.MOTORISTA_ACEITO,
  CorridaStatus.MOTORISTA_A_CAMINHO,
  CorridaStatus.MOTORISTA_CHEGOU,
  CorridaStatus.EM_ANDAMENTO,
  CorridaStatus.FINALIZADA,
];
const GENERIC_STATUS_TARGETS = [CorridaStatus.BUSCANDO_MOTORISTA, CorridaStatus.MOTORISTA_A_CAMINHO, CorridaStatus.MOTORISTA_CHEGOU];

const OCUPADO_STATUSES = [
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
    private readonly emailService: EmailService,
    private readonly pricingRulesService: PricingRulesService,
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
  ) {}

  // Estados 02 e 05 — lê CORRIDAS_CONFIG do tenant de uma vez só (mesma
  // configuração de Painel Master > Corridas > Configurações) e devolve os
  // dois valores usados no RideAcceptedDto: tempo de espera gratuito (Estado
  // 05, WaitingPassengerCard) e tempo visível do card de corrida aceita
  // (Estado 02, RideAcceptedContainer no mobile, antes fixo em
  // CARD_VISIBLE_MS=6000). Sem configuração salva (tenant nunca abriu a
  // tela, ou chave ausente), cai nos padrões de produto — nunca undefined
  // pro app.
  private async getConfiguracoesCorridas(tenantId: string): Promise<{ tempoEsperaGratuitoMinutos: number; tempoCardAceitoSegundos: number }> {
    const settings = await this.settingsService.findAll(tenantId);
    const raw = settings[CORRIDAS_CONFIG_SETTINGS_KEY];
    let parsed: { tempoMaximoEsperaMinutos?: number; tempoCardAceitoSegundos?: number } = {};
    if (raw) {
      try {
        parsed = JSON.parse(raw) as typeof parsed;
      } catch {
        parsed = {};
      }
    }
    const minutos = Number(parsed.tempoMaximoEsperaMinutos);
    const segundos = Number(parsed.tempoCardAceitoSegundos);
    return {
      tempoEsperaGratuitoMinutos: Number.isFinite(minutos) && minutos > 0 ? minutos : TEMPO_ESPERA_GRATUITO_PADRAO_MIN,
      tempoCardAceitoSegundos: Number.isFinite(segundos) && segundos > 0 ? segundos : TEMPO_CARD_ACEITO_PADRAO_SEG,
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
    page = 1,
    limit = 20,
  ) {
    const tenantId = requester ? scopedTenantId(requester, tenantIdParam) : tenantIdParam;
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
      passageiroId = passageiro?.id ?? '__nenhum__';
    }

    if (tenantId) query.andWhere('c.tenant_id = :tenantId', { tenantId });
    if (passageiroId) query.andWhere('c.passageiro_id = :passageiroId', { passageiroId });
    if (motoristaId) query.andWhere('c.motorista_id = :motoristaId', { motoristaId });
    if (status) query.andWhere('c.status = :status', { status });

    const total = await query.getCount();
    const data = await query
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('c.created_at', 'DESC')
      .getMany();

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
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
    const servicoMap = new Map(servicos.map((s) => [s.id, { nome: s.nome, icone: s.icone }]));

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
          return s ? { id: sid, nome: s.nome, icone: s.icone } : null;
        })
        .filter((s): s is { id: string; nome: string; icone: string } => !!s),
      servicosNomes: (c.serviceOptionIds ?? []).map((sid) => servicoMap.get(sid)?.nome).filter((n): n is string => !!n),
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
    return enriquecida;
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

  async findMinhas(userId: string, filtros: MinhasFiltros, page = 1, limit = 20) {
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
    const servicoMap = new Map(servicos.map((s) => [s.id, { nome: s.nome, icone: s.icone }]));
    const avaliadaSet = new Set(avaliacoes.map((a) => a.rideId));

    return corridas.map((c) => ({
      ...c,
      motoristaNome: c.motoristaId ? (motoristaMap.get(c.motoristaId) ?? null) : null,
      categoriaNome: c.categoriaId ? (categoriaMap.get(c.categoriaId) ?? null) : null,
      servicos: (c.serviceOptionIds ?? [])
        .map((sid) => {
          const s = servicoMap.get(sid);
          return s ? { id: sid, nome: s.nome, icone: s.icone } : null;
        })
        .filter((s): s is { id: string; nome: string; icone: string } => !!s),
      avaliadoPeloPassageiro: avaliadaSet.has(c.id),
    }));
  }

  async findMinhasComoPassageiro(userId: string, filtros: MinhasFiltros, page = 1, limit = 20) {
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

  private async resumoGanhosPeriodo(motoristaId: string, desde: Date): Promise<{ corridas: number; ganho: number; km: number }> {
    const row = await this.corridasRepository.createQueryBuilder('c')
      .where('c.motorista_id = :motoristaId', { motoristaId })
      .andWhere('c.status = :status', { status: CorridaStatus.FINALIZADA })
      .andWhere('c.finalizado_at >= :desde', { desde })
      .select('COUNT(*)', 'corridas')
      .addSelect('COALESCE(SUM(c.valor_motorista), 0)', 'ganho')
      .addSelect('COALESCE(SUM(c.distancia_km), 0)', 'km')
      .getRawOne<{ corridas: string; ganho: string; km: string }>();
    return { corridas: Number(row?.corridas ?? 0), ganho: Number(row?.ganho ?? 0), km: Number(row?.km ?? 0) };
  }

  private async ganhoPorCategoria(motoristaId: string, desde: Date) {
    const rows: { categoriaId: string; total: string; corridas: string }[] = await this.corridasRepository.createQueryBuilder('c')
      .where('c.motorista_id = :motoristaId', { motoristaId })
      .andWhere('c.status = :status', { status: CorridaStatus.FINALIZADA })
      .andWhere('c.finalizado_at >= :desde', { desde })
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
  private async ganhoPorServico(motoristaId: string, desde: Date) {
    const rows: { servico_id: string; total: string; corridas: string }[] = await this.corridasRepository.manager.query(
      `SELECT elem AS servico_id, COALESCE(SUM(c.valor_motorista),0) AS total, COUNT(*) AS corridas
       FROM corridas c, LATERAL jsonb_array_elements_text(c.service_option_ids) AS elem
       WHERE c.motorista_id = $1 AND c.status = 'FINALIZADA' AND c.finalizado_at >= $2
         AND c.service_option_ids IS NOT NULL AND jsonb_array_length(c.service_option_ids) > 0
       GROUP BY elem`,
      [motoristaId, desde],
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

  private async serieGanhos(motoristaId: string, period: 'today' | 'week' | 'month', desde: Date) {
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
  private async taxaCancelamento(motoristaId: string, desde: Date): Promise<number> {
    const [aceitas, canceladas] = await Promise.all([
      this.corridasRepository.createQueryBuilder('c')
        .where('c.motorista_id = :motoristaId', { motoristaId })
        .andWhere('c.aceito_at >= :desde', { desde })
        .getCount(),
      this.corridasRepository.createQueryBuilder('c')
        .where('c.motorista_id = :motoristaId', { motoristaId })
        .andWhere('c.status = :status', { status: CorridaStatus.CANCELADA })
        .andWhere('c.cancelado_at >= :desde', { desde })
        .getCount(),
    ]);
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

  async getResumoGanhos(motoristaId: string, period: 'today' | 'week' | 'month' = 'week') {
    const { hoje, semana, mes } = this.periodRanges();
    const desde = period === 'today' ? hoje : period === 'month' ? mes : semana;

    const [resumo, porCategoria, porServico, series, taxaCancelamento, comparativoSemana] = await Promise.all([
      this.resumoGanhosPeriodo(motoristaId, desde),
      this.ganhoPorCategoria(motoristaId, desde),
      this.ganhoPorServico(motoristaId, desde),
      this.serieGanhos(motoristaId, period, desde),
      this.taxaCancelamento(motoristaId, desde),
      this.comparativoSemana(motoristaId),
    ]);

    return {
      period,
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

  async getResumoGanhosMotorista(motoristaId: string, requester: RequestingUser, period?: 'today' | 'week' | 'month') {
    const motorista = await this.motoristasRepository.findOne({ where: { id: motoristaId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado');
    assertTenantAccess(motorista.tenantId, requester);
    return this.getResumoGanhos(motoristaId, period);
  }

  // Fluxo Confirmação e Pagamento (antes de buscar motorista) — a corrida é
  // criada aqui, mas o Dispatch Engine só é acionado depois do pagamento
  // resolvido: Dinheiro/Carteira resolvem na hora (síncrono), Cartão cobra
  // na hora (síncrono, Asaas), Pix fica pendente até o webhook confirmar
  // (WebhooksService → iniciarDespachoSeAprovado). Pagamento recusado/saldo
  // insuficiente cancela a corrida recém-criada em vez de deixá-la solta,
  // nunca despachada, pra sempre.
  async create(dto: CreateCorridaDto): Promise<Corrida> {
    const corrida = this.corridasRepository.create({
      ...dto,
      status: CorridaStatus.SOLICITADA,
    });
    const saved = await this.corridasRepository.save(corrida);

    try {
      switch (dto.pagamentoMetodo) {
        case PagamentoMetodo.CARTEIRA_DIGITAL: {
          const valor = await this.valorEstimadoParaCobranca(saved);
          await this.walletsService.bloquearSaldoInterno(dto.passageiroId, valor, `Reserva da corrida ${saved.id}`);
          await this.corridasRepository.update(saved.id, { pagamentoStatus: PagamentoStatus.APROVADO, carteiraReservaValor: valor });
          await this.iniciarDespacho(await this.findOne(saved.id));
          break;
        }
        case PagamentoMetodo.CARTAO_CREDITO:
        case PagamentoMetodo.CARTAO_DEBITO: {
          const valor = await this.valorEstimadoParaCobranca(saved);
          const method = dto.pagamentoMetodo === PagamentoMetodo.CARTAO_CREDITO ? GatewayPaymentMethod.CARTAO_CREDITO : GatewayPaymentMethod.CARTAO_DEBITO;
          const payment = await this.paymentsService.create({
            rideId: saved.id, tenantId: saved.tenantId, passengerId: saved.passageiroId, amount: valor, method,
          });
          if (payment.status !== GatewayPaymentStatus.APROVADO) {
            await this.corridasRepository.update(saved.id, { pagamentoStatus: PagamentoStatus.RECUSADO });
            throw new BadRequestException('Pagamento recusado pelo cartão. Tente outro cartão ou forma de pagamento.');
          }
          await this.corridasRepository.update(saved.id, { pagamentoStatus: PagamentoStatus.APROVADO });
          await this.iniciarDespacho(await this.findOne(saved.id));
          break;
        }
        case PagamentoMetodo.PIX: {
          const valor = await this.valorEstimadoParaCobranca(saved);
          await this.paymentsService.create({
            rideId: saved.id, tenantId: saved.tenantId, passengerId: saved.passageiroId, amount: valor, method: GatewayPaymentMethod.PIX,
          });
          // Fica pendente de propósito — o app mostra o QR e aguarda; o
          // Dispatch Engine só roda quando o webhook confirmar o pagamento
          // (ver WebhooksService.tentarConciliarPagamentoCorrida).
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
  private async iniciarDespacho(corrida: Corrida): Promise<void> {
    try {
      const ocupados = await this.motoristasOcupados(corrida.tenantId);
      const { metodo, convocados } = await this.dispatchService.resolve({
        tenantId: corrida.tenantId,
        origemLat: corrida.origemLat,
        origemLng: corrida.origemLng,
        categoriaId: corrida.categoriaId,
        serviceOptionIds: corrida.serviceOptionIds,
        ocupados,
      });
      await this.corridasRepository.update(corrida.id, {
        status: convocados.length > 0 ? CorridaStatus.BUSCANDO_MOTORISTA : corrida.status,
        metodoDespacho: metodo,
        motoristasConvocados: convocados,
      });
      await this.notificarMotoristasConvocados(corrida.id, corrida.tenantId, convocados);
    } catch (err) {
      this.logger.warn(`Dispatch falhou pra corrida ${corrida.id}, seguindo disponível pra atribuição manual: ${(err as Error).message}`);
    }
  }

  // Chamado só por WebhooksService quando o Payment de uma corrida com Pix
  // pendente é confirmado — nunca por um endpoint direto (confirmação de
  // pagamento é sempre gatilho do gateway). Idempotente: corrida que já saiu
  // de SOLICITADA (já despachada, cancelada etc.) é no-op.
  async iniciarDespachoSeAprovado(rideId: string): Promise<void> {
    const corrida = await this.corridasRepository.findOne({ where: { id: rideId } });
    if (!corrida || corrida.status !== CorridaStatus.SOLICITADA || corrida.pagamentoStatus === PagamentoStatus.APROVADO) return;
    await this.corridasRepository.update(rideId, { pagamentoStatus: PagamentoStatus.APROVADO });
    await this.iniciarDespacho(await this.findOne(rideId));
  }

  // Reversão do pagamento no cancelamento — chamado por cancelar() abaixo,
  // best-effort (nunca impede o cancelamento em si de acontecer).
  private async reverterPagamento(corrida: Corrida): Promise<void> {
    switch (corrida.pagamentoMetodo) {
      case PagamentoMetodo.CARTEIRA_DIGITAL:
        if (corrida.carteiraReservaValor) {
          await this.walletsService.liberarSaldoInterno(corrida.passageiroId, Number(corrida.carteiraReservaValor), `Corrida ${corrida.id} cancelada`);
        }
        break;
      case PagamentoMetodo.CARTAO_CREDITO:
      case PagamentoMetodo.CARTAO_DEBITO:
      case PagamentoMetodo.PIX:
        await this.paymentsService.reverterPorCancelamentoCorrida(corrida.id);
        break;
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

  async update(id: string, dto: UpdateCorridaDto): Promise<Corrida> {
    await this.findOne(id);
    await this.corridasRepository.update(id, dto);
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
  private async notificarPassageiroAceite(corrida: Corrida, motoristaId: string): Promise<void> {
    const [passageiro, motorista] = await Promise.all([
      this.passageirosRepository.findOne({ where: { id: corrida.passageiroId } }),
      this.motoristasRepository.findOne({ where: { id: motoristaId } }),
    ]);
    if (!passageiro) return;
    await this.notificationsService.notifyRideAccepted(
      passageiro.fcmToken ?? undefined, passageiro.id, corrida.tenantId, corrida.id, motorista?.name ?? 'Motorista',
    );
  }

  private async notificarPassageiroChegada(corrida: Corrida): Promise<void> {
    const passageiro = await this.passageirosRepository.findOne({ where: { id: corrida.passageiroId } });
    if (!passageiro) return;
    await this.notificationsService.notifyDriverArrived(passageiro.fcmToken ?? undefined, passageiro.id, corrida.tenantId, corrida.id);
  }

  private async notificarPassageiroInicio(corrida: Corrida): Promise<void> {
    const passageiro = await this.passageirosRepository.findOne({ where: { id: corrida.passageiroId } });
    if (!passageiro) return;
    await this.notificationsService.notifyRideStarted(passageiro.fcmToken ?? undefined, passageiro.id, corrida.tenantId, corrida.id);
  }

  private async notificarPassageiroFinalizacao(corrida: Corrida, valorTotal: number): Promise<void> {
    const passageiro = await this.passageirosRepository.findOne({ where: { id: corrida.passageiroId } });
    if (!passageiro) return;
    await this.notificationsService.notifyRideFinished(
      passageiro.fcmToken ?? undefined, passageiro.id, corrida.tenantId, corrida.id, valorTotal.toFixed(2),
    );
  }

  // Janela de aceite da oferta (BR-CORRIDA-EXP-001/002/003) — segundos
  // decorridos desde a criação da corrida, calculados DENTRO do próprio
  // Postgres (now() - created_at), nunca comparando corrida.createdAt (lido
  // via TypeORM) contra Date.now() do Node — achado ao vivo verificando esta
  // correção: `created_at` é `timestamp without time zone` numa sessão com
  // TIMEZONE America/Sao_Paulo, e o driver pg lê o valor de volta como se já
  // fosse UTC, sem reaplicar o offset — todo Date lido assim fica ~3h
  // atrasado em relação a um `new Date()` real. Comparar dois valores
  // computados pelo mesmo Postgres cancela esse desvio. `getOfertaPendente`
  // (exibição) e `aceitar` (reforço) usam ESTE mesmo cálculo — uma única
  // regra, sem margem pra UI e backend discordarem no limite da janela.
  private async segundosDesdeCriacao(corridaId: string): Promise<number | null> {
    const rows = await this.corridasRepository.manager.query(
      `SELECT EXTRACT(EPOCH FROM (now() - created_at)) AS elapsed FROM corridas WHERE id = $1`,
      [corridaId],
    );
    if (!rows?.length) return null;
    return Number(rows[0].elapsed);
  }

  private async janelaAceiteSeg(tenantId: string): Promise<number> {
    const gerais = await this.dispatchService.getGerais(tenantId);
    return Number(gerais.tempoPadraoAceiteSeg ?? 15);
  }

  // BR-CORRIDA-EXP-001/002/003 — achado real da auditoria operacional: a
  // janela de expiração (tempoPadraoAceiteSeg, mesma configuração já usada
  // por getOfertaPendente pra esconder a oferta da tela do motorista) só era
  // reforçada na exibição — o backend continuava aceitando uma oferta bem
  // depois dela ter sumido da UI.
  async aceitar(id: string, motoristaId: string, veiculoId: string, lat?: number, lng?: number): Promise<Corrida> {
    const corridaAtual = await this.corridasRepository.findOne({ where: { id } });
    if (!corridaAtual) throw new NotFoundException('Corrida não encontrada');

    const tempoAceiteSeg = await this.janelaAceiteSeg(corridaAtual.tenantId);
    const elapsed = await this.segundosDesdeCriacao(id);
    if (elapsed !== null && elapsed > tempoAceiteSeg) {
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

    const result = await this.corridasRepository.update(
      { id, status: In([CorridaStatus.SOLICITADA, CorridaStatus.BUSCANDO_MOTORISTA]) } as any,
      {
        status: CorridaStatus.MOTORISTA_ACEITO, motoristaId, veiculoId, aceitoAt: new Date(),
        // Card 02 — posição real do motorista no momento do aceite, quando o
        // app já teve permissão de localização (best-effort: nunca bloqueia
        // o aceite por falta dela).
        aceitoLat: lat ?? null,
        aceitoLng: lng ?? null,
      },
    );

    if (!result.affected) {
      const corrida = await this.corridasRepository.findOne({ where: { id } });
      if (!corrida) throw new NotFoundException('Corrida não encontrada');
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
    return corrida;
  }

  async iniciar(id: string): Promise<Corrida> {
    const corrida = await this.findOne(id);
    if (corrida.status !== CorridaStatus.MOTORISTA_CHEGOU) {
      throw new BadRequestException('Corrida não pode ser iniciada no status atual');
    }
    const iniciadoAt = new Date();
    await this.corridasRepository.update(id, {
      status: CorridaStatus.EM_ANDAMENTO,
      iniciadoAt,
    });
    // Estado 06/07 — RIDE_STARTED marca o instante do embarque; RIDE_IN_PROGRESS
    // é disparado junto (a corrida entra em andamento no mesmo instante) —
    // atualizações de posição durante o trajeto continuam vindo do canal já
    // existente 'driver.location' (WebSocket, ver EventsGateway), não é
    // reemitido a cada ping pra não duplicar o mesmo dado em dois eventos.
    void this.rideEventsService.registrar({ rideId: id, tenantId: corrida.tenantId, event: 'RIDE_STARTED' });
    void this.rideEventsService.registrar({ rideId: id, tenantId: corrida.tenantId, event: 'RIDE_IN_PROGRESS' });
    void this.notificarPassageiroInicio(corrida).catch((err) =>
      this.logger.warn(`Notificação de início falhou (corrida ${id}): ${(err as Error).message}`),
    );
    return this.findOne(id);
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

  async chegarNaParada(id: string, index: number): Promise<Corrida> {
    const corrida = await this.findOne(id);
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

  async concluirParada(id: string, index: number): Promise<Corrida> {
    const corrida = await this.findOne(id);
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

  async finalizar(
    id: string, distanciaKm: number, duracaoMinutos: number, valorTotal: number,
    pedagios = 0, taxaEspera = 0,
  ): Promise<Corrida> {
    const corrida = await this.findOne(id);
    if (corrida.status !== CorridaStatus.EM_ANDAMENTO) {
      throw new BadRequestException('Corrida não pode ser finalizada no status atual');
    }
    // Não deixa finalizar pulando parada — todas precisam estar concluídas
    // (mesmo raciocínio de ordem sequencial de chegarNaParada/concluirParada acima).
    if (corrida.paradas?.some((p) => !p.concluidaAt)) {
      throw new BadRequestException('Todas as paradas precisam ser concluídas antes de finalizar a corrida');
    }

    // RN-MON-002: calcular tarifa pela PricingRule do tenant (se configurada)
    const fareCalculado = await this.pricingRulesService.calculateFare(
      corrida.tenantId,
      distanciaKm,
      duracaoMinutos,
    );
    const valorBase = fareCalculado ?? valorTotal;
    const finalizadoAtBase = new Date();

    // Tarifas Dinâmicas (P4 — hardening): antes desta chamada, o acréscimo
    // configurado (dia/horário) só existia na estimativa manual do
    // atendimento — o fechamento real de uma corrida nunca consultava
    // `DynamicFareRule`, então o valor cobrado de fato nunca refletia o
    // acréscimo. `tarifaDinamicaMultiplicador` já existia na entidade
    // (coluna sempre default 1) sem nenhum código que a calculasse de verdade.
    const acrescimoPercentual = await this.dynamicFaresService.calcularAcrescimoTotal(corrida.tenantId, finalizadoAtBase, corrida.categoriaId);
    const multiplicador = +(1 + acrescimoPercentual / 100).toFixed(4);
    // Estado 09 — pedágios e taxa de espera (Estado 05, se acumulada) somam-se
    // por fora do multiplicador dinâmico: são valores fixos informados pelo
    // motorista/calculados pelo tempo real de espera, não uma tarifa por km/min.
    const valorFinal = +((valorBase * multiplicador) + Number(pedagios) + Number(taxaEspera)).toFixed(2);

    // RN-MON-001/002: divisão dinâmica pelo BillingPlan do tenant (sobre o
    // valor já com o acréscimo dinâmico aplicado — a franquia/motorista
    // recebem o percentual configurado sobre o preço real cobrado do
    // passageiro, não sobre a tarifa base sem o acréscimo).
    const { comissaoPlataforma, valorMotorista } =
      await this.billingPlansService.calculateCommission(corrida.tenantId, valorFinal);

    const finalizadoAt = finalizadoAtBase;
    await this.corridasRepository.update(id, {
      status: CorridaStatus.FINALIZADA,
      distanciaKm,
      duracaoMinutos,
      tarifaBase: valorBase,
      tarifaDinamicaMultiplicador: multiplicador,
      valorTotal: valorFinal,
      comissaoPlataforma,
      valorMotorista,
      pedagios: pedagios || null,
      taxaEspera: taxaEspera || null,
      finalizadoAt: finalizadoAtBase,
    });
    const corridaFinalizada = await this.findOne(id);

    // RN: contadores de "corridas realizadas" e "última corrida" exibidos nos
    // módulos Motoristas/Passageiros vêm daqui — única transição que fecha
    // uma corrida de verdade (increment em SQL pra evitar race condition).
    await this.passageirosRepository.increment({ id: corrida.passageiroId }, 'totalRides', 1);
    await this.passageirosRepository.update(corrida.passageiroId, { lastRideAt: finalizadoAt });

    if (corrida.motoristaId) {
      const motorista = await this.motoristasRepository.findOne({ where: { id: corrida.motoristaId } });
      if (motorista) {
        await this.motoristasRepository.increment({ id: corrida.motoristaId }, 'totalRides', 1);
        await this.motoristasRepository.update(corrida.motoristaId, { lastRideAt: finalizadoAt });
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

    // Estado 09 — Repasses. `calculateCommission()` acima já resolve
    // motorista x "o resto" (comissaoPlataforma). OperationalRule é quem
    // decide como "o resto" se divide entre franquia e matriz (percentuais
    // cadastrados em Gestão Operacional, cascata tenant→categoria→global) —
    // as duas engines não competem: billing plan decide o corte do
    // motorista, operational rule decide o corte do que sobra. Best-effort:
    // uma falha na liquidação nunca desfaz a corrida já finalizada (mesma
    // filosofia já usada em create()/dispatch) — fica visível no log pra
    // reconciliação manual via Auditoria Operacional.
    if (corrida.motoristaId) {
      void this.liquidarRepasses(corridaFinalizada, comissaoPlataforma, valorMotorista).catch((err) =>
        this.logger.warn(`Liquidação de repasses falhou pra corrida ${id}: ${(err as Error).message}`),
      );
    }

    // Captura da reserva da Carteira (Confirmação e Pagamento reservou
    // carteiraReservaValor na criação, via bloquearSaldoInterno — nunca
    // capturou de vez antes da corrida). Libera a reserva inteira de volta
    // pro saldo disponível e só então debita o valor FINAL real (pode
    // diferir do estimado reservado) — se o final for maior que a reserva,
    // debitSettlement só terá sucesso se o saldo total (já com a reserva
    // liberada) cobrir a diferença. Best-effort/não-bloqueante, mesma
    // filosofia de liquidarRepasses acima: a corrida já foi marcada
    // FINALIZADA antes disso, uma falha de saldo insuficiente não desfaz a
    // corrida, fica visível no log pra cobrança manual/reconciliação.
    if (corrida.pagamentoMetodo === PagamentoMetodo.CARTEIRA_DIGITAL) {
      void (async () => {
        if (corrida.carteiraReservaValor) {
          await this.walletsService.liberarSaldoInterno(corrida.passageiroId, Number(corrida.carteiraReservaValor), `Captura da corrida ${corrida.id}`);
        }
        await this.walletsService.debitSettlement({
          ownerId: corrida.passageiroId, tenantId: corrida.tenantId, amount: valorFinal,
          referenceId: corrida.id, description: `Pagamento da corrida ${corrida.id} via Carteira`,
        });
      })().catch((err) =>
        this.logger.warn(`Captura de carteira falhou pra corrida ${id}: ${(err as Error).message}`),
      );
    }

    // Motor de Cashback (Carteira do Passageiro) — mesma filosofia best-effort
    // de liquidarRepasses/captura de carteira acima: uma falha aqui nunca
    // desfaz a corrida já finalizada, só fica visível no log.
    void this.marketingService.aplicarCashbackSeElegivel(corridaFinalizada, valorFinal).catch((err) =>
      this.logger.warn(`Cashback falhou pra corrida ${id}: ${(err as Error).message}`),
    );

    void this.rideEventsService.registrar({
      rideId: id, tenantId: corrida.tenantId, event: 'RIDE_COMPLETED',
      metadata: { valorTotal: valorFinal, valorMotorista, comissaoPlataforma, distanciaKm, duracaoMinutos },
    });
    void this.notificarPassageiroFinalizacao(corrida, valorFinal).catch((err) =>
      this.logger.warn(`Notificação de finalização falhou (corrida ${id}): ${(err as Error).message}`),
    );

    return corridaFinalizada;
  }

  // Estado 09 — gera os 3 repasses reais (motorista/franquia/matriz) na
  // carteira, reaproveitando o Financial Settlement Engine já existente
  // (WalletsService.creditSettlement/registrarRoyalty, mesmo usado por
  // PaymentsService.settle()) — idempotente por referenceId=corrida.id, então
  // reprocessar a mesma corrida (retry manual) nunca duplica saldo.
  private async liquidarRepasses(corrida: Corrida, comissaoPlataforma: number, valorMotorista: number): Promise<void> {
    if (valorMotorista > 0) {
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
    if (!(comissaoPlataforma > 0)) return;

    const regra = await this.operationalRulesService.resolve(corrida.tenantId, corrida.categoriaId ?? undefined);
    const pctFranquia = Number(regra.percentualFranquia);
    const pctMatriz = Number(regra.percentualMatriz);
    const denom = pctFranquia + pctMatriz || 1;
    const valorFranquia = +(comissaoPlataforma * (pctFranquia / denom)).toFixed(2);
    const valorMatriz = +(comissaoPlataforma - valorFranquia).toFixed(2);

    if (valorFranquia > 0) {
      await this.walletsService.creditSettlement({
        ownerId: corrida.tenantId, ownerType: WalletOwnerType.TENANT, tenantId: corrida.tenantId,
        amount: valorFranquia, referenceId: corrida.id, description: `Retenção da corrida ${corrida.id} (franquia)`,
        type: TransactionType.COMISSAO,
      });
    }
    if (valorMatriz > 0) {
      // ROYALTY debitado da própria carteira da franquia (mesmo mecanismo de
      // registrarRoyalty() mensal) — resumoMatriz() já soma todo ROYALTY da
      // rede, então o corte da Matriz por corrida aparece ali sem precisar de
      // uma carteira "matriz" dedicada (que não existe: WalletOwnerType só
      // tem DRIVER/TENANT — ver doc/ROADMAP.md).
      await this.walletsService.registrarRoyalty(
        corrida.tenantId, valorMatriz, `ride-${corrida.id}`, `Royalty da corrida ${corrida.id} (matriz)`,
      );
    }
  }

  async cancelar(id: string, motivo: CancelamentoMotivo, descricao?: string): Promise<Corrida> {
    const corrida = await this.findOne(id);
    const isCancelable = [
      CorridaStatus.SOLICITADA,
      CorridaStatus.BUSCANDO_MOTORISTA,
      CorridaStatus.MOTORISTA_ACEITO,
      CorridaStatus.MOTORISTA_A_CAMINHO,
      CorridaStatus.MOTORISTA_CHEGOU,
    ].includes(corrida.status);

    if (!isCancelable) {
      throw new BadRequestException('Corrida não pode ser cancelada no status atual');
    }

    await this.corridasRepository.update(id, {
      status: CorridaStatus.CANCELADA,
      cancelamentoMotivo: motivo,
      cancelamentoDescricao: descricao,
      canceladoAt: new Date(),
    });
    // cancelledBy não é rastreado aqui: cancelar() é chamado tanto pelo
    // passageiro quanto pelo motorista/admin sem um `requester` no
    // parâmetro atual — nunca inventar o autor, só o fato real (motivo).
    // `ride.cancelled` (minúsculo, só sala da corrida) mantido por
    // compatibilidade — é o nome que o mobile já escuta em useRideSocket.ts.
    // RIDE_CANCELLED (via RideEventsService) é o evento novo, persistido em
    // ride_events e replicado pra sala do tenant — o que o Painel Master
    // (Corridas em Tempo Real, Central Operacional) realmente escuta.
    this.eventsGateway.broadcastToRide(id, 'ride.cancelled', { corridaId: id, motivo, descricao: descricao ?? null });
    void this.rideEventsService.registrar({
      rideId: id, tenantId: corrida.tenantId, event: 'RIDE_CANCELLED',
      metadata: { motivo, descricao: descricao ?? null },
    });
    // Reversão do pagamento (libera reserva da Carteira / estorna cartão já
    // cobrado / cancela cobrança Pix pendente) — best-effort, nunca desfaz o
    // cancelamento já persistido acima se a reversão falhar.
    void this.reverterPagamento(corrida).catch((err) =>
      this.logger.warn(`Reversão de pagamento falhou pra corrida ${id}: ${(err as Error).message}`),
    );
    // Motorista já sabia se foi ele quem cancelou (MOTORISTA_CANCELOU) — só
    // notifica quando a corrida tinha motorista designado e o cancelamento
    // veio de outra origem (passageiro, timeout, etc.).
    if (corrida.motoristaId && motivo !== CancelamentoMotivo.MOTORISTA_CANCELOU) {
      void this.notificarMotoristaCancelamento(corrida, motivo).catch((err) =>
        this.logger.warn(`Notificação de cancelamento falhou (corrida ${id}): ${(err as Error).message}`),
      );
    }
    return this.findOne(id);
  }

  private async notificarMotoristaCancelamento(corrida: Corrida, motivo: CancelamentoMotivo): Promise<void> {
    const motorista = await this.motoristasRepository.findOne({ where: { id: corrida.motoristaId } });
    if (!motorista?.userId) return;
    await this.notificationsService.notifyRideCancelled(
      motorista.fcmToken ?? undefined, motorista.userId, corrida.tenantId, corrida.id,
      CANCELAMENTO_MOTIVO_LABEL[motivo] ?? motivo,
    );
  }

  async atualizarStatus(id: string, status: CorridaStatus, requester: RequestingUser, lat?: number, lng?: number): Promise<Corrida> {
    const corrida = await this.findOne(id);
    if (!MASTER_ROLES.includes(requester.role) && corrida.tenantId !== requester.tenantId) {
      throw new ForbiddenException('Acesso negado a corrida de outro tenant');
    }
    if (!GENERIC_STATUS_TARGETS.includes(status)) {
      throw new BadRequestException(
        `Transição para ${status} deve usar o endpoint dedicado (aceitar/iniciar/finalizar/cancelar), não PATCH /:id/status`,
      );
    }
    const currentIndex = LIFECYCLE_ORDER.indexOf(corrida.status);
    const targetIndex = LIFECYCLE_ORDER.indexOf(status);
    if (currentIndex === -1 || targetIndex !== currentIndex + 1) {
      throw new BadRequestException(`Corrida não pode ir de ${corrida.status} para ${status}`);
    }

    // Estado 04 — Cheguei ao Local: além do status, persiste o momento/posição
    // reais da chegada e já abre a janela de espera (Estado 05 não tem status
    // próprio — é o mesmo MOTORISTA_CHEGOU com waitingStartedAt preenchido).
    const extra: Partial<Corrida> = {};
    if (status === CorridaStatus.MOTORISTA_CHEGOU) {
      extra.arrivedAt = new Date();
      extra.arrivedLat = lat ?? null;
      extra.arrivedLng = lng ?? null;
      extra.waitingStartedAt = new Date();
    }
    await this.corridasRepository.update(id, { status, ...extra });

    if (status === CorridaStatus.MOTORISTA_A_CAMINHO) {
      void this.rideEventsService.registrar({ rideId: id, tenantId: corrida.tenantId, event: 'DRIVER_EN_ROUTE' });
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
  ) {
    const [categoria, servicosEncontrados] = await Promise.all([
      categoriaId ? this.serviceCategoriesRepository.findOne({ where: { id: categoriaId } }) : Promise.resolve(null),
      serviceOptionIds?.length ? this.customServicesRepository.find({ where: { id: In(serviceOptionIds) } }) : Promise.resolve([]),
    ]);

    // Incompatibilidade validada no servidor (BR-RIDE-025): um serviço com
    // categoriaId próprio só é aplicado/cobrado se bater com a categoria
    // pedida — nunca confia que o app já filtrou certo do lado do cliente.
    // Sem categoriaId no serviço = disponível pra qualquer categoria.
    const servicosSolicitados = servicosEncontrados.filter(
      (s) => !s.categoriaId || s.categoriaId === categoriaId,
    );

    const totalServicos = +servicosSolicitados
      .reduce((acc, s) => acc + Number((s.config?.precificacao as { valor?: number } | undefined)?.valor ?? 0), 0)
      .toFixed(2);

    // Tarifa base: mesma fonte real usada em finalizar() (PricingRulesService,
    // regra única do tenant). Sem regra configurada, cai pro cálculo por
    // categoria (ServiceCategory.baseFare/pricePerKm/pricePerMinute) — campos
    // reais já cadastrados pela franquia, nunca antes lidos por nenhum cálculo
    // de tarifa; não é uma segunda engine concorrente, é o mesmo formato de
    // conta (base + km + minuto, piso no valor mínimo) com outra fonte de
    // configuração quando a primeira não existe.
    const tarifaBaseCalculada = await this.pricingRulesService.calculateFare(tenantId, distanciaKm, tempoMin);
    const tarifaBase = tarifaBaseCalculada ?? (categoria
      ? +Math.max(
        Number(categoria.baseFare) + distanciaKm * Number(categoria.pricePerKm) + tempoMin * Number(categoria.pricePerMinute),
        Number(categoria.minimumFare),
      ).toFixed(2)
      : 0);
    const acrescimoPercentual = await this.dynamicFaresService.calcularAcrescimoTotal(tenantId, new Date(), categoriaId);
    const taxasAdicionais = +(tarifaBase * (acrescimoPercentual / 100)).toFixed(2);
    const total = +(tarifaBase + taxasAdicionais + totalServicos).toFixed(2);

    return { categoria, servicosSolicitados, tarifaBase, totalServicos, taxasAdicionais, total, acrescimoPercentual };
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
    const distanciaCorridaKm = corrida.origemLat != null && corrida.origemLng != null && corrida.destinoLat != null && corrida.destinoLng != null
      ? +haversineKm(Number(corrida.origemLat), Number(corrida.origemLng), Number(corrida.destinoLat), Number(corrida.destinoLng)).toFixed(1)
      : 0;
    const tempoEmbarqueMin = kmParaMinutos(distanciaEmbarqueKm);
    const tempoCorridaMin = kmParaMinutos(distanciaCorridaKm);

    const { categoria, servicosSolicitados, tarifaBase, totalServicos, taxasAdicionais, total } =
      await this.calcularTarifaPorDistancia(corrida.tenantId, distanciaCorridaKm, tempoCorridaMin, corrida.categoriaId, corrida.serviceOptionIds);

    return {
      categoria, servicosSolicitados, posicaoMotorista,
      distanciaEmbarqueKm, tempoEmbarqueMin, distanciaCorridaKm, tempoCorridaMin,
      tarifaBase, totalServicos, taxasAdicionais, total,
    };
  }

  // Tela de Solicitar Corrida (app passageiro) — estimativa ANTES de criar a
  // corrida (BR-RIDE-024: recalculada a cada mudança de categoria/serviços).
  // Reaproveita a MESMA fórmula real de tarifa (calcularTarifaPorDistancia)
  // — nunca um cálculo local/paralelo no app. Distância em linha reta
  // (mesmo raciocínio/limite documentado acima), somando cada trecho quando
  // há paradas intermediárias (origem→parada1→...→destino) — sem isso, uma
  // corrida com paradas cotaria como se elas não existissem.
  async estimarCorrida(params: {
    tenantId: string; origemLat: number; origemLng: number; destinoLat: number; destinoLng: number;
    paradas?: { lat: number; lng: number }[]; categoriaId?: string; serviceOptionIds?: string[];
  }) {
    const pontos = [
      { lat: params.origemLat, lng: params.origemLng },
      ...(params.paradas ?? []),
      { lat: params.destinoLat, lng: params.destinoLng },
    ];
    let distanciaKm = 0;
    for (let i = 0; i < pontos.length - 1; i++) {
      distanciaKm += haversineKm(pontos[i].lat, pontos[i].lng, pontos[i + 1].lat, pontos[i + 1].lng);
    }
    distanciaKm = +distanciaKm.toFixed(1);
    const tempoMin = kmParaMinutos(distanciaKm);

    const { categoria, servicosSolicitados, tarifaBase, totalServicos, taxasAdicionais, total, acrescimoPercentual } =
      await this.calcularTarifaPorDistancia(params.tenantId, distanciaKm, tempoMin, params.categoriaId ?? null, params.serviceOptionIds);

    return {
      distanciaKm, tempoMin, categoria, servicosSolicitados,
      tarifaBase, totalServicos, taxasAdicionais, acrescimoPercentual, total,
    };
  }

  // Split 2 — Card de Oferta de Corrida. Monta o RideOfferDto completo pro
  // motorista logado (resolvido pelo userId do JWT — mesmo padrão de
  // MotoristasService.listServiceOptions). Retorna null quando não há oferta
  // pendente (estado normal, não erro): motorista sem conta vinculada, sem
  // corrida te convocando, ou oferta já expirada (tempoAceiteSeg do tenant).
  async getOfertaPendente(userId: string): Promise<RideOfferDto | null> {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) return null;

    const corrida = await this.corridasRepository
      .createQueryBuilder('c')
      .where('c.tenant_id = :tenantId', { tenantId: motorista.tenantId })
      .andWhere('c.status IN (:...status)', { status: [CorridaStatus.SOLICITADA, CorridaStatus.BUSCANDO_MOTORISTA] })
      .andWhere('c.motoristas_convocados @> :convocado::jsonb', { convocado: JSON.stringify([motorista.id]) })
      .orderBy('c.created_at', 'ASC')
      .getOne();
    if (!corrida) return null;

    // Mesma regra de janela do reforço em aceitar() — elapsed calculado no
    // Postgres, nunca corrida.createdAt (TypeORM) vs Date.now(). expiresAt no
    // DTO é derivado do mesmo par (now - elapsed + janela) pro app exibir o
    // contador; some da tela exatamente quando o backend passa a recusar.
    const tempoAceiteSeg = await this.janelaAceiteSeg(corrida.tenantId);
    const elapsed = await this.segundosDesdeCriacao(corrida.id);
    if (elapsed !== null && elapsed > tempoAceiteSeg) return null;
    const expiresAt = new Date(Date.now() + (tempoAceiteSeg - (elapsed ?? 0)) * 1000);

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

    // Ganho real do motorista (estimativa pré-corrida) — mesmo cálculo usado
    // de fato no fechamento (linha ~377), nunca antes chamado na oferta.
    const { valorMotorista, comissaoPlataforma } = await this.billingPlansService.calculateCommission(corrida.tenantId, total);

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
        valorAdicional: Number((s.config?.precificacao as { valor?: number } | undefined)?.valor ?? 0),
      })),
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
    const { tempoEsperaGratuitoMinutos, tempoCardAceitoSegundos } = await this.getConfiguracoesCorridas(corrida.tenantId);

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
      tempoCardAceitoSegundos,
      passageiro: {
        id: passageiro.id,
        name: passageiro.name,
        fotoUrl: passageiro.profilePhotoUrl ?? null,
        rating: Number(passageiro.rating),
        totalRides: passageiro.totalRides,
        phone: passageiro.phone ?? null,
      },
      categoria: categoria
        ? { id: categoria.id, name: categoria.name, iconUrl: categoria.iconUrl ?? null }
        : { id: '', name: 'Não especificada', iconUrl: null },
      servicos: servicosSolicitados.map((s) => ({
        id: s.id,
        nome: s.nome,
        icone: s.icone,
        valorAdicional: Number((s.config?.precificacao as { valor?: number } | undefined)?.valor ?? 0),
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

    const { categoria, servicosSolicitados, tarifaBase, totalServicos, taxasAdicionais, total } =
      await this.calcularCorridaFinanceiro(corrida, motorista.id);

    return {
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
        phone: motorista.phone ?? null,
      },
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
        valorAdicional: Number((s.config?.precificacao as { valor?: number } | undefined)?.valor ?? 0),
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
    };
  }

  // Card 02 — Mensagem Rápida (unidirecional — ver CreateCorridaMensagens).
  // Só o motorista da própria corrida pode enviar (ForbiddenException senão,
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
  // podendo aceitar. Sem convocado nenhum sobrando, a corrida volta pra
  // SOLICITADA (disponível pra atribuição manual), sem inventar um
  // re-despacho automático que o motor não tem hoje.
  async recusar(id: string, motoristaId: string): Promise<Corrida> {
    const corrida = await this.findOne(id);
    if (!corrida.motoristasConvocados?.includes(motoristaId)) {
      throw new BadRequestException('Motorista não está convocado para esta corrida');
    }
    const restantes = corrida.motoristasConvocados.filter((mid) => mid !== motoristaId);
    await this.corridasRepository.update(id, {
      motoristasConvocados: restantes,
      status: restantes.length === 0 && corrida.status === CorridaStatus.BUSCANDO_MOTORISTA ? CorridaStatus.SOLICITADA : corrida.status,
    });
    return this.findOne(id);
  }

  // Wrapper pro controller: resolve o Motorista a partir do userId do JWT
  // (mesmo padrão de getOfertaPendente) antes de aplicar recusar().
  async recusarComoMotorista(corridaId: string, userId: string): Promise<Corrida> {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
    return this.recusar(corridaId, motorista.id);
  }

  // Estado 10 — Avaliação do Passageiro pelo motorista. Não usa o módulo
  // genérico `ratings` (POST /ratings) porque este exige `toUserId` — um
  // `users.id` real — e Passageiro ainda não tem conta de usuário vinculada
  // (não existe app/login de passageiro; ver CLAUDE.md). Escreve direto nas
  // colunas já existentes em Corrida (ratingPassageiro/comentarioPassageiro,
  // criadas há tempos, nunca preenchidas por nenhum fluxo) e recalcula a
  // média real do passageiro a partir do histórico de corridas — mesmo
  // espírito de RatingsService.getAverageForUser(), sem inventar uma segunda
  // tabela de avaliações pra um caso que a primeira não suporta ainda.
  async avaliarComoMotorista(corridaId: string, userId: string, score: number, comentario?: string): Promise<Corrida> {
    if (score < 1 || score > 5) throw new BadRequestException('Nota deve ser entre 1 e 5');
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');

    const corrida = await this.findOne(corridaId);
    if (corrida.motoristaId !== motorista.id) {
      throw new ForbiddenException('Apenas o motorista da corrida pode avaliar o passageiro');
    }
    if (corrida.status !== CorridaStatus.FINALIZADA) {
      throw new BadRequestException('Só é possível avaliar após a corrida ser finalizada');
    }
    if (corrida.ratingPassageiro != null) {
      throw new BadRequestException('Esta corrida já foi avaliada');
    }

    await this.corridasRepository.update(corridaId, {
      ratingPassageiro: score,
      comentarioPassageiro: comentario ?? null,
    });

    await this.passageirosRepository.manager.query(
      `UPDATE passageiros SET rating = (
         SELECT AVG(rating_passageiro) FROM corridas
         WHERE passageiro_id = $1 AND rating_passageiro IS NOT NULL
       ) WHERE id = $1`,
      [corrida.passageiroId],
    );

    return this.findOne(corridaId);
  }

  // Painel Master — timeline completa do ciclo operacional (Estado por
  // Estado), consumida por VisualizarCorridaModal (ver recomendação da
  // auditoria: sem componente novo no sidebar, só um bloco a mais no modal
  // já existente).
  async listarEventos(id: string, requester: RequestingUser) {
    await this.findOne(id, requester); // valida acesso multi-tenant
    return this.rideEventsService.listByRide(id);
  }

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

    return {
      total,
      emAndamento,
      finalizadas,
      canceladas,
      receitaTotal: parseFloat(receitaResult?.total || '0'),
    };
  }

  // Agregação real pro Mapa de Calor — sem entidade nova (ver doc/ROADMAP.md). "Região"
  // é a franquia (tenant) real, não sub-áreas fictícias (Centro/Zona Norte/...) que o
  // protótipo antigo inventava: nada no banco hoje guarda coordenada de bairro/zona.
  // Corridas não têm categoria vinculada (só o veículo, num enum diferente do real
  // ServiceCategory) — por isso não existe filtro de categoria aqui.
  async getHeatmapData(params: { tenantId?: string; dataInicial?: string; dataFinal?: string; status?: CorridaStatus }) {
    const base = this.corridasRepository
      .createQueryBuilder('c')
      .where('c.origem_lat IS NOT NULL AND c.origem_lng IS NOT NULL');
    if (params.tenantId) base.andWhere('c.tenant_id = :tenantId', { tenantId: params.tenantId });
    if (params.dataInicial) base.andWhere('c.created_at >= :di', { di: params.dataInicial });
    if (params.dataFinal) base.andWhere('c.created_at <= :df', { df: params.dataFinal });
    if (params.status) base.andWhere('c.status = :status', { status: params.status });

    // Pontos do blob de calor: amostra recente (o HeatmapLayer do Google não precisa de
    // cada corrida pra desenhar a densidade — os totais abaixo, esses sim, são exatos).
    const pointsRaw = await base
      .clone()
      .select('c.origem_lat', 'lat')
      .addSelect('c.origem_lng', 'lng')
      .orderBy('c.created_at', 'DESC')
      .limit(4000)
      .getRawMany();
    const points = pointsRaw.map((p) => ({ lat: Number(p.lat), lng: Number(p.lng), weight: 1 }));

    const porFranquiaRaw = await base
      .clone()
      .select('c.tenant_id', 'tenantId')
      .addSelect('COUNT(*)', 'corridas')
      .addSelect("COUNT(*) FILTER (WHERE c.status = 'FINALIZADA')", 'finalizadas')
      .addSelect("COUNT(*) FILTER (WHERE c.status = 'CANCELADA')", 'canceladas')
      .addSelect('COUNT(DISTINCT c.motorista_id)', 'motoristasEnvolvidos')
      .addSelect('COUNT(DISTINCT c.passageiro_id)', 'passageirosEnvolvidos')
      .addSelect('AVG(c.origem_lat)', 'centroLat')
      .addSelect('AVG(c.origem_lng)', 'centroLng')
      .groupBy('c.tenant_id')
      .getRawMany();

    const picoHorasRaw = await base
      .clone()
      .select('c.tenant_id', 'tenantId')
      .addSelect('EXTRACT(HOUR FROM c.created_at)', 'hora')
      .addSelect('COUNT(*)', 'total')
      .groupBy('c.tenant_id, hora')
      .getRawMany();
    const horasPorTenant = new Map<string, { hora: number; total: number }[]>();
    for (const r of picoHorasRaw) {
      const lista = horasPorTenant.get(r.tenantId) ?? [];
      lista.push({ hora: Number(r.hora), total: Number(r.total) });
      horasPorTenant.set(r.tenantId, lista);
    }

    const picoDiaRaw = await base
      .clone()
      .select("TO_CHAR(c.created_at, 'ID')", 'diaIso')
      .addSelect('COUNT(*)', 'total')
      .groupBy("TO_CHAR(c.created_at, 'ID')")
      .orderBy('total', 'DESC')
      .limit(1)
      .getRawOne();
    const diaMaisMovimentado = picoDiaRaw ? DIAS_SEMANA_ISO[Number(picoDiaRaw.diaIso)] : null;

    const tenantIds = porFranquiaRaw.map((r) => r.tenantId).filter(Boolean);
    const tenants = await this.tenantsService.findByIds(tenantIds);
    const nomes = new Map(tenants.map((t) => [t.id, t.name]));

    const franquias = porFranquiaRaw.map((r) => {
      const horas = (horasPorTenant.get(r.tenantId) ?? []).sort((a, b) => b.total - a.total).slice(0, 3);
      return {
        tenantId: r.tenantId,
        nome: nomes.get(r.tenantId) ?? 'Franquia removida',
        corridas: Number(r.corridas),
        finalizadas: Number(r.finalizadas),
        canceladas: Number(r.canceladas),
        motoristasEnvolvidos: Number(r.motoristasEnvolvidos),
        passageirosEnvolvidos: Number(r.passageirosEnvolvidos),
        centro: { lat: Number(r.centroLat), lng: Number(r.centroLng) },
        horariosPico: horas.map((h) => `${String(h.hora).padStart(2, '0')}h`),
      };
    }).sort((a, b) => b.corridas - a.corridas);

    return { points, franquias, diaMaisMovimentado };
  }

  // "Status Operacional da Cidade" — indicador agregado (verde/amarelo/vermelho),
  // NUNCA posições de motoristas (GET /tracking/drivers/online é vetado pro DRIVER
  // de propósito — ver tracking.controller.ts). Heurística inicial (não calibrada
  // contra dado histórico real ainda): demanda = corridas pendentes ÷ motoristas
  // online; sem motorista online, qualquer corrida pendente já é "alto".
  async getStatusOperacional(user: RequestingUser, tenantIdParam?: string): Promise<{ nivel: 'baixo' | 'moderado' | 'alto'; motoristasOnline: number; corridasPendentes: number }> {
    const tenantId = scopedTenantId(user, tenantIdParam);
    const [onlineDrivers, corridasPendentes] = await Promise.all([
      this.trackingService.getDriversOnline(user, tenantId),
      this.corridasRepository.count({ where: { tenantId, status: In([CorridaStatus.SOLICITADA, CorridaStatus.BUSCANDO_MOTORISTA]) } }),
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
