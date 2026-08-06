import { Injectable, Logger, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Corrida, CorridaStatus, CancelamentoMotivo } from './entities/corrida.entity';
import { CorridaMensagem, CorridaMensagemTexto, CORRIDA_MENSAGEM_LABEL } from './entities/corrida-mensagem.entity';
import { CreateCorridaDto } from './dto/create-corrida.dto';
import { UpdateCorridaDto } from './dto/update-corrida.dto';
import { RideOfferDto } from './dto/ride-offer.dto';
import { RideAcceptedDto } from './dto/ride-accepted.dto';
import { Motorista } from '../motoristas/entities/motorista.entity';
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

// Split 2 — estimativa de velocidade média urbana pra converter distância
// (haversine, sem roteamento real — mesma técnica já usada em
// DispatchService.resolve()) em tempo estimado no card de oferta. Não existe
// integração de rotas reais (Google Directions) no backend hoje; documentado
// como estimativa, nunca exibido como tempo exato.
const VELOCIDADE_MEDIA_URBANA_KMH = 30;
const kmParaMinutos = (km: number) => Math.round((km / VELOCIDADE_MEDIA_URBANA_KMH) * 60);

const DIAS_SEMANA_ISO = ['', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];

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
    requester?: RequestingUser,
    tenantIdParam?: string,
    passageiroId?: string,
    motoristaId?: string,
    status?: CorridaStatus,
    page = 1,
    limit = 20,
  ) {
    const tenantId = requester ? scopedTenantId(requester, tenantIdParam) : tenantIdParam;
    const query = this.corridasRepository.createQueryBuilder('c');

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

  async create(dto: CreateCorridaDto): Promise<Corrida> {
    const corrida = this.corridasRepository.create({
      ...dto,
      status: CorridaStatus.SOLICITADA,
    });
    const saved = await this.corridasRepository.save(corrida);

    // Dispatch Engine (P3 — hardening): antes desta chamada, os 6 modelos de
    // despacho configuráveis (Mais Próximo/Rodízio/Motorista Específico/Leilão/
    // Prioridade/Híbrido) não tinham nenhum efeito real — toda corrida dependia
    // de atribuição manual pelo atendimento. Falha aqui não derruba a criação
    // da corrida (ela continua existindo e disponível pra atribuição manual);
    // é só o motor de busca automática que não roda.
    try {
      const ocupados = await this.motoristasOcupados(saved.tenantId);
      // Split 2 — categoriaId/serviceOptionIds agora chegam ao motor de
      // despacho: antes disso, DispatchService.resolve() recebia o parâmetro
      // mas create() nunca passava — matchDriverCategories()/matchDriverServices()
      // nunca filtravam nada de verdade num pedido real.
      const { metodo, convocados } = await this.dispatchService.resolve({
        tenantId: saved.tenantId,
        origemLat: saved.origemLat,
        origemLng: saved.origemLng,
        categoriaId: saved.categoriaId,
        serviceOptionIds: saved.serviceOptionIds,
        ocupados,
      });
      await this.corridasRepository.update(saved.id, {
        status: convocados.length > 0 ? CorridaStatus.BUSCANDO_MOTORISTA : saved.status,
        metodoDespacho: metodo,
        motoristasConvocados: convocados,
      });
      if (convocados.length > 0) {
        void this.notificarConvocados(saved.id, saved.tenantId, saved.origemEndereco, convocados);
      }
    } catch (err) {
      this.logger.warn(`Dispatch falhou pra corrida ${saved.id}, seguindo disponível pra atribuição manual: ${(err as Error).message}`);
    }

    return this.findOne(saved.id);
  }

  // Split 2 — Card de Oferta de Corrida: notifyNewRide() já existia
  // (backend/src/notifications) mas nunca era chamado por nenhum fluxo real.
  // Silenciosa por motorista: um motorista sem `userId` (cadastro feito pelo
  // admin, sem conta de app) ou falha isolada de push não deve impedir os
  // demais convocados de serem avisados.
  private async notificarConvocados(corridaId: string, tenantId: string, origemEndereco: string, convocados: string[]): Promise<void> {
    const motoristas = await this.motoristasRepository.find({ where: { id: In(convocados) } });
    await Promise.all(
      motoristas
        .filter((m) => m.userId)
        .map((m) =>
          this.notificationsService
            .notifyNewRide(m.fcmToken ?? undefined, m.userId as string, tenantId, corridaId, origemEndereco)
            .catch((err) => this.logger.warn(`Notificação de nova oferta falhou pro motorista ${m.id}: ${(err as Error).message}`)),
        ),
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
  // nenhuma era chamada por nenhum fluxo real (só notifyNewRide, pro
  // motorista convocado, já estava conectado — ver notificarConvocados
  // acima). Cada uma é best-effort/silenciosa: falha de push nunca desfaz a
  // transição de status em si, só fica visível no log (mesmo padrão já
  // usado ali em cima).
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

  async aceitar(id: string, motoristaId: string, veiculoId: string, lat?: number, lng?: number): Promise<Corrida> {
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
    return this.findOne(id);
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
  private async calcularCorridaFinanceiro(corrida: Corrida, motoristaId: string) {
    const [categoria, servicosSolicitados, posicoes] = await Promise.all([
      corrida.categoriaId ? this.serviceCategoriesRepository.findOne({ where: { id: corrida.categoriaId } }) : Promise.resolve(null),
      corrida.serviceOptionIds?.length ? this.customServicesRepository.find({ where: { id: In(corrida.serviceOptionIds) } }) : Promise.resolve([]),
      this.trackingService.getDriverPositions({ role: Role.MASTER_ADMIN, tenantId: undefined }, corrida.tenantId),
    ]);

    const posicaoMotorista = posicoes.find((p) => p.driverId === motoristaId);
    const distanciaEmbarqueKm = posicaoMotorista && corrida.origemLat != null && corrida.origemLng != null
      ? +haversineKm(Number(posicaoMotorista.lat), Number(posicaoMotorista.lng), Number(corrida.origemLat), Number(corrida.origemLng)).toFixed(1)
      : 0;
    const distanciaCorridaKm = corrida.origemLat != null && corrida.origemLng != null && corrida.destinoLat != null && corrida.destinoLng != null
      ? +haversineKm(Number(corrida.origemLat), Number(corrida.origemLng), Number(corrida.destinoLat), Number(corrida.destinoLng)).toFixed(1)
      : 0;
    const tempoEmbarqueMin = kmParaMinutos(distanciaEmbarqueKm);
    const tempoCorridaMin = kmParaMinutos(distanciaCorridaKm);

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
    const tarifaBaseCalculada = await this.pricingRulesService.calculateFare(corrida.tenantId, distanciaCorridaKm, tempoCorridaMin);
    const tarifaBase = tarifaBaseCalculada ?? (categoria
      ? +Math.max(
        Number(categoria.baseFare) + distanciaCorridaKm * Number(categoria.pricePerKm) + tempoCorridaMin * Number(categoria.pricePerMinute),
        Number(categoria.minimumFare),
      ).toFixed(2)
      : 0);
    const acrescimoPercentual = await this.dynamicFaresService.calcularAcrescimoTotal(corrida.tenantId, new Date(), corrida.categoriaId);
    const taxasAdicionais = +(tarifaBase * (acrescimoPercentual / 100)).toFixed(2);
    const total = +(tarifaBase + taxasAdicionais + totalServicos).toFixed(2);

    return {
      categoria, servicosSolicitados, posicaoMotorista,
      distanciaEmbarqueKm, tempoEmbarqueMin, distanciaCorridaKm, tempoCorridaMin,
      tarifaBase, totalServicos, taxasAdicionais, total,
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

    const gerais = await this.dispatchService.getGerais(corrida.tenantId);
    const tempoAceiteSeg = Number(gerais.tempoPadraoAceiteSeg ?? 15);
    const expiresAt = new Date(corrida.createdAt.getTime() + tempoAceiteSeg * 1000);
    if (expiresAt.getTime() <= Date.now()) return null;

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
}
