import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { ProgressaoService } from '../progressao/progressao.service';
import { compararComPrioridade } from '../progressao/progressao.regras';

type PrioridadeNivel = { toleranciaKm: number; mapa: Map<string, number> };
import { DispatchSettings } from './entities/dispatch-settings.entity';
import { DispatchCategoryRule } from './entities/dispatch-category-rule.entity';
import { DispatchModel } from './entities/dispatch-model.entity';
import { UpdateMetodosDto, UpdateRaioDto, UpdateExcecoesDto, UpdateGeraisDto, UpsertCategoryRuleDto, CreateModelDto, UpdateModelDto, METODOS_VALIDOS } from './dto/dispatch.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ADMIN_ROLES, MASTER_ROLES, Role } from '../roles/roles.enum';
import { Motorista, MotoristaOnlineStatus, MotoristaSatus } from '../motoristas/entities/motorista.entity';
import { DriverServiceOption } from '../motoristas/entities/driver-service-option.entity';
import { DriverDocument, DriverDocumentStatus } from '../motoristas/entities/driver-document.entity';
import { DriverDocumentType } from '../motoristas/entities/driver-document-type.entity';
import { Veiculo, VeiculoStatus } from '../veiculos/entities/veiculo.entity';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { motoristaAtendeElegibilidade, servicoBloqueiaDespachoIncompativel } from '../custom-services/custom-service-eligibility';
import { TrackingService } from '../tracking/tracking.service';
import { haversineKm } from '../common/utils/haversine.util';
import { MetricsService } from '../observability/metrics.service';
import { BUSCA_PROXIMIDADE, BuscaProximidade } from './busca-proximidade';
import { DiariaElegibilidadeService } from '../billing-plans/diaria-elegibilidade.service';

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

// Gate Final Enterprise (2ª passagem) — `categoriasAplicaveis` por método e
// o sub-objeto `inteligente` (que só continha esse campo) foram removidos:
// nada disso jamais foi lido pelo motor (ver mesclarMetodos/resolve).
const DEFAULT_METODOS = {
  metodoAtivo: 'OFERTA_ABERTA',
  ofertaAberta: { ativo: true, maxMotoristas: 10, tempoAceiteSeg: 15, expandirAutomaticamente: true, intervaloExpansaoSeg: 10, raioMaximoKm: 10 },
  proximidade: { raioInicialKm: 2, tempoAceiteSeg: 15, expandirAutomaticamente: true, incrementoRaioKm: 1, raioMaximoKm: 8 },
  filaRotativa: { criterio: 'MAIS_TEMPO_SEM_CORRIDA' },
  favorito: { ativo: false, tempoPrioridadeSeg: 30, aposTempoEsgotado: 'OFERTA_ABERTA' },
  especifico: { permiteFranquia: true, permiteMatriz: true },
};

// Mesmo corte de "online por ping" de TrackingService.getDriverPositions.
const ONLINE_POR_PING_MS = 5 * 60 * 1000;

const DEFAULT_RAIO = {
  raioInicialKm: 3, raioMaximoKm: 10, incrementoKm: 1, tempoEntreExpansoesSeg: 10,
  expandirAteEncontrar: true,
};

const DEFAULT_EXCECOES = {
  exigeOnline: true, exigeAprovado: true, exigeVeiculoAprovado: true, exigeDocumentacaoValida: true, exigeCnhValida: true,
  semBloqueiosAdministrativos: true, semSuspensaoOperacional: true,
  permiteMultiplasCorridasSimultaneas: false, permiteCorridaDurantePausa: false, permiteCorridaSemFotoAprovada: false,
};

const DEFAULT_GERAIS = {
  tempoPadraoAceiteSeg: 15, raioInicialPadraoKm: 3, raioMaximoPadraoKm: 10, expansaoAutomatica: true, tempoEntreExpansoesSeg: 10,
  cancelarAutomaticamenteExpiradas: true, reencaminharRecusadas: true, expandirBuscaAutomaticamente: true, registrarHistoricoDistribuicao: true,
};

// Portões de segurança que NUNCA podem ser desligados via config de despacho
// — status ATIVO já é a fonte única de "motorista pode operar" da
// plataforma inteira (ver comentário em MotoristaSatus). Ver updateExcecoes().
const EXCECOES_TRAVADAS_EM_TRUE = ['exigeAprovado', 'semBloqueiosAdministrativos', 'semSuspensaoOperacional'] as const;

// Mescla com os defaults campo a campo — protege contra configs salvas antes
// da introdução de um campo novo E higieniza chaves legadas (Gate Final
// Enterprise): `pick()` só deixa passar as chaves que o motor de fato usa, de
// forma que uma linha antiga com `categoriasAplicaveis`/`inteligente`
// persistidos NUNCA é devolvida ao cliente (senão o PATCH seguinte,
// reenviando o objeto do GET, tomaria 400 no ValidationPipe `forbidNonWhitelisted`).
function pick<T extends Record<string, any>>(fonte: Record<string, any> | null | undefined, base: T): T {
  const out: Record<string, any> = {};
  for (const chave of Object.keys(base)) out[chave] = fonte?.[chave] ?? base[chave];
  return out as T;
}
function mesclarMetodos(salvo: Record<string, any> | null | undefined): Record<string, any> {
  if (!salvo) return DEFAULT_METODOS;
  return {
    metodoAtivo: salvo.metodoAtivo ?? DEFAULT_METODOS.metodoAtivo,
    ofertaAberta: pick(salvo.ofertaAberta, DEFAULT_METODOS.ofertaAberta),
    proximidade: pick(salvo.proximidade, DEFAULT_METODOS.proximidade),
    filaRotativa: pick(salvo.filaRotativa, DEFAULT_METODOS.filaRotativa),
    favorito: pick(salvo.favorito, DEFAULT_METODOS.favorito),
    especifico: pick(salvo.especifico, DEFAULT_METODOS.especifico),
  };
}

const METODO_CHAVE: Record<string, string> = {
  OFERTA_ABERTA: 'ofertaAberta', PROXIMIDADE: 'proximidade', FILA_ROTATIVA: 'filaRotativa',
  FAVORITO: 'favorito', ESPECIFICO: 'especifico', INTELIGENTE: 'inteligente',
};

function modelosPadrao(tenantId: string | null): Partial<DispatchModel>[] {
  const base = (nome: string, descricao: string, metodoPrincipal: string, overrides: Record<string, any> = {}): Partial<DispatchModel> => ({
    tenantId, nome, descricao, metodoPrincipal, padrao: true,
    configuracoes: { ...DEFAULT_METODOS, metodoAtivo: metodoPrincipal, ...overrides },
  });
  return [
    base('Modelo Uber', 'Oferta aberta rápida com expansão automática de raio.', 'OFERTA_ABERTA', { ofertaAberta: { ...DEFAULT_METODOS.ofertaAberta, tempoAceiteSeg: 12, maxMotoristas: 15 } }),
    base('Modelo Oferta Aberta', 'Configuração padrão de oferta aberta da plataforma.', 'OFERTA_ABERTA'),
    base('Modelo Cooperativa', 'Fila rotativa por ordem de entrada, distribuição igualitária.', 'FILA_ROTATIVA', { filaRotativa: { ...DEFAULT_METODOS.filaRotativa, criterio: 'ORDEM_ENTRADA' } }),
    base('Modelo Premium', 'Proximidade com raio inicial reduzido para resposta mais ágil.', 'PROXIMIDADE', { proximidade: { ...DEFAULT_METODOS.proximidade, raioInicialKm: 1, tempoAceiteSeg: 10 } }),
    base('Modelo Executivo', 'Motorista favorito com fallback para proximidade.', 'FAVORITO', { favorito: { ...DEFAULT_METODOS.favorito, ativo: true, tempoPrioridadeSeg: 45, aposTempoEsgotado: 'PROXIMIDADE' } }),
  ];
}

// Elegível pra receber corrida: aprovado e sem bloqueio administrativo. Sem
// coluna "online" própria — a exceção "exigeOnline" é aplicada via
// TrackingService (ping recente), não via status do cadastro.
const STATUS_APTOS = [MotoristaSatus.ATIVO];

// Split 2 — Card de Oferta de Corrida. Filtros reais aplicados em resolve()
// antes de convocar qualquer motorista, funções puras pra serem testadas
// isoladamente. Nenhum dos dois inventa categoria/serviço: ausência de
// exigência (categoriaId nulo / serviceOptionIds vazio) nunca filtra ninguém
// — mesma filosofia "honesta" do resto do motor de despacho.
export function matchDriverCategories(driverCategoryIds: Set<string>, categoriaId?: string | null): boolean {
  if (!categoriaId) return true;
  return driverCategoryIds.has(categoriaId);
}

export function matchDriverServices(driverServiceOptionIds: Set<string>, requestedServiceOptionIds?: string[] | null): boolean {
  if (!requestedServiceOptionIds || requestedServiceOptionIds.length === 0) return true;
  return requestedServiceOptionIds.every((id) => driverServiceOptionIds.has(id));
}

// COMP-F4-01 — o filtro de elegibilidade só olhava o ping recente
// (TrackingService): um motorista que tocou "Ficar offline" continuava sendo
// convocado por até 5 min (o ping antigo ainda contava como "online"). O
// estado online vem do servidor (motoristas.online_status, gravado por
// MotoristasService.setOnlineStatus e zerado por forcarOffline — P0-16):
//   • OFFLINE explícito nunca recebe oferta, nem com exigeOnline=false;
//   • exigeOnline=true (padrão) exige ONLINE de fato (null = nunca ficou
//     online, mesmo tratamento que o app dá em getMe/getAccountStatus);
//   • exigeOnline=false aceita quem não está OFFLINE.
export function disponivelPeloStatusOnline(status: MotoristaOnlineStatus | null | undefined, exigeOnline: boolean): boolean {
  if (status === MotoristaOnlineStatus.OFFLINE) return false;
  return exigeOnline ? status === MotoristaOnlineStatus.ONLINE : true;
}

export interface DispatchResolveParams {
  tenantId: string;
  origemLat?: number | null;
  origemLng?: number | null;
  categoriaId?: string | null;
  /** CustomService.id dos Serviços Personalizados solicitados (Split 2) — só
   * convoca motoristas que possuem TODOS (ver matchDriverServices). */
  serviceOptionIds?: string[] | null;
  /** Motoristas do tenant já em outra corrida ativa (calculado pelo chamador — evita
   * o DispatchModule precisar importar CorridasModule e criar um ciclo de módulos). */
  ocupados?: Set<string>;
  /** Gate Enterprise: motoristas que já RECUSARAM esta corrida explicitamente
   * (ver CorridasService.recusar) — nunca reconvocados numa onda de expansão
   * seguinte (RN-053; também quem deixou a oferta vencer). Mesmo motivo de `ocupados`
   * ser injetado pelo chamador em vez de consultado aqui. */
  excluirIds?: Set<string>;
  /** Gate Enterprise (Fila Rotativa — critério MENOS_CORRIDAS_DIA): contagem de
   * corridas de hoje por motorista, calculada pelo chamador pelo mesmo motivo
   * de `ocupados`. Motorista ausente do mapa conta como 0. */
  corridasHojePorMotorista?: Map<string, number>;
  /** Raio atual da busca, em km — passado pelo job de expansão progressiva
   * (DispatchFollowUp). Quando ausente, `resolve()` usa o raioInicialKm
   * efetivo da cascata Categoria→Tenant→Rede (primeira onda). */
  raioAtualKm?: number;
}

export interface DispatchResolveResult {
  /** Método configurado pela cascata (o que aparece na tela/auditoria). */
  metodo: string;
  /** Algoritmo REALMENTE usado pra escolher os convocados desta chamada —
   * só diverge de `metodo` pros dois casos sem modelagem de dado suficiente
   * (FAVORITO sem motorista-preferido-do-passageiro em nenhuma entidade do
   * produto, ESPECIFICO sem motorista-solicitado na Corrida): nesses casos
   * cai imediatamente pro algoritmo real configurado como fallback, nunca
   * finge uma espera/priorização que não existe. */
  algoritmoAplicado: string;
  convocados: string[];
}

export interface EffectiveDispatchConfig {
  metodo: string;
  tempoAceiteSeg: number;
  raioInicialKm: number;
  raioMaximoKm: number;
  incrementoKm: number;
  tempoEntreExpansoesSeg: number;
  expandirAutomatico: boolean;
  criterioFilaRotativa: string;
  origemCascata: 'CATEGORIA' | 'TENANT' | 'REDE';
}

@Injectable()
export class DispatchService {
  private readonly logger = new Logger(DispatchService.name);

  constructor(
    @InjectRepository(DispatchSettings) private readonly settingsRepo: Repository<DispatchSettings>,
    @InjectRepository(DispatchCategoryRule) private readonly ruleRepo: Repository<DispatchCategoryRule>,
    @InjectRepository(DispatchModel) private readonly modelRepo: Repository<DispatchModel>,
    @InjectRepository(Motorista) private readonly motoristaRepo: Repository<Motorista>,
    @InjectRepository(Veiculo) private readonly veiculoRepo: Repository<Veiculo>,
    @InjectRepository(DriverServiceOption) private readonly driverServiceOptionRepo: Repository<DriverServiceOption>,
    @InjectRepository(DriverDocumentType) private readonly driverDocumentTypeRepo: Repository<DriverDocumentType>,
    @InjectRepository(DriverDocument) private readonly driverDocumentRepo: Repository<DriverDocument>,
    @InjectRepository(CustomService) private readonly customServiceRepo: Repository<CustomService>,
    private readonly auditLogsService: AuditLogsService,
    private readonly trackingService: TrackingService,
    private readonly metricsService: MetricsService,
    @Optional() @Inject(BUSCA_PROXIMIDADE) private readonly buscaProximidade?: BuscaProximidade,
    @Optional() private readonly diariaElegibilidade?: DiariaElegibilidadeService,
    @Optional() private readonly progressao?: ProgressaoService,
  ) {}

  // ─── Cascata efetiva (Gate Enterprise — Critério 2/3) ──────────────────
  // Categoria → Tenant (método específico + Raio de Atendimento) → Rede
  // (Configurações Gerais). Fonte ÚNICA usada tanto por resolve() (quem é
  // convocado) quanto por CorridasService.janelaAceiteSeg (quando a oferta
  // expira) — antes desta função existir, o tempo de aceite da oferta
  // SEMPRE usava só `gerais.tempoPadraoAceiteSeg`, ignorando por completo o
  // `tempoAceiteSeg` da categoria e do método ativo (ambos editáveis nas
  // telas Regras por Categoria / Métodos de Distribuição, nenhum dos dois
  // jamais lido em runtime). "Configurações Gerais" e "Raio de Atendimento"
  // têm campos redundantes (raio inicial/máximo padrão, tempo entre
  // expansões) — em vez de um dos dois ficar morto por precedência simples,
  // os dois compõem por MIN: Gerais funciona como TETO de rede que a tela
  // dedicada de Raio só pode apertar, nunca afrouxar.
  async resolveEffectiveDispatchConfig(tenantId: string | null, categoriaId?: string | null): Promise<EffectiveDispatchConfig> {
    const [metodos, raio, gerais] = await Promise.all([this.getMetodos(tenantId), this.getRaio(tenantId), this.getGerais(tenantId)]);

    let metodo = String(metodos.metodoAtivo ?? 'OFERTA_ABERTA');
    const metodoChave = METODO_CHAVE[metodo] ?? 'ofertaAberta';
    const metodoCfg: Record<string, any> = (metodos as any)[metodoChave] ?? {};

    let tempoAceiteSeg = Number(gerais.tempoPadraoAceiteSeg ?? 15);
    let raioInicialKm = Math.min(Number(raio.raioInicialKm ?? 3), Number(gerais.raioInicialPadraoKm ?? 3));
    let raioMaximoKm = Math.min(Number(raio.raioMaximoKm ?? 10), Number(gerais.raioMaximoPadraoKm ?? 10));
    let incrementoKm = Number(raio.incrementoKm ?? 1);
    let tempoEntreExpansoesSeg = Math.min(Number(raio.tempoEntreExpansoesSeg ?? 10), Number(gerais.tempoEntreExpansoesSeg ?? 10));
    let expandirAutomatico = gerais.expansaoAutomatica !== false && gerais.expandirBuscaAutomaticamente !== false && raio.expandirAteEncontrar !== false;
    const criterioFilaRotativa = String(metodos.filaRotativa?.criterio ?? 'MAIS_TEMPO_SEM_CORRIDA');

    // Camada método-específico (tenant): cada método tem seus próprios
    // campos reais na tela de Métodos de Distribuição.
    if (metodoChave === 'ofertaAberta') {
      tempoAceiteSeg = Number(metodoCfg.tempoAceiteSeg ?? tempoAceiteSeg);
      raioMaximoKm = Math.min(raioMaximoKm, Number(metodoCfg.raioMaximoKm ?? raioMaximoKm));
      tempoEntreExpansoesSeg = Number(metodoCfg.intervaloExpansaoSeg ?? tempoEntreExpansoesSeg);
      expandirAutomatico = expandirAutomatico && metodoCfg.expandirAutomaticamente !== false;
    } else if (metodoChave === 'proximidade') {
      tempoAceiteSeg = Number(metodoCfg.tempoAceiteSeg ?? tempoAceiteSeg);
      raioInicialKm = Number(metodoCfg.raioInicialKm ?? raioInicialKm);
      raioMaximoKm = Math.min(raioMaximoKm, Number(metodoCfg.raioMaximoKm ?? raioMaximoKm));
      incrementoKm = Number(metodoCfg.incrementoRaioKm ?? incrementoKm);
      expandirAutomatico = expandirAutomatico && metodoCfg.expandirAutomaticamente !== false;
    } else if (metodoChave === 'favorito') {
      tempoAceiteSeg = Number(metodoCfg.tempoPrioridadeSeg ?? tempoAceiteSeg);
    }

    // Camada categoria (mais específica): DispatchCategoryRule, só quando
    // ATIVA — sobrepõe método/tempo/raio/expansão do tenant inteiro.
    let origemCascata: 'CATEGORIA' | 'TENANT' | 'REDE' = tenantId ? 'TENANT' : 'REDE';
    if (categoriaId) {
      const regra = await this.ruleRepo.findOne({ where: { tenantId: tenantId === null ? IsNull() : tenantId, categoriaId, ativo: true } });
      if (regra) {
        metodo = regra.metodo;
        tempoAceiteSeg = Number(regra.tempoAceiteSeg);
        raioInicialKm = Number(regra.raioInicialKm);
        raioMaximoKm = Number(regra.raioMaximoKm);
        expandirAutomatico = expandirAutomatico && regra.expansaoAutomatica !== false;
        origemCascata = 'CATEGORIA';
      }
    }

    return { metodo, tempoAceiteSeg, raioInicialKm, raioMaximoKm, incrementoKm, tempoEntreExpansoesSeg, expandirAutomatico, criterioFilaRotativa, origemCascata };
  }

  // ─── Escolha do algoritmo dentro de um conjunto já elegível ────────────
  private compararDistancia(
    a: { motorista?: Motorista; distanciaKm: number | null }, b: { motorista?: Motorista; distanciaKm: number | null }, prio?: PrioridadeNivel | null,
  ): number {
    // Progressão — a prioridade do nível de fidelidade só desempata motoristas
    // a distâncias equivalentes (≤ tolerância); fora disso vale o mais perto.
    if (prio && a.motorista && b.motorista) {
      return compararComPrioridade(
        { distanciaKm: a.distanciaKm, prioridade: prio.mapa.get(a.motorista.id) ?? 0 },
        { distanciaKm: b.distanciaKm, prioridade: prio.mapa.get(b.motorista.id) ?? 0 },
        prio.toleranciaKm,
      );
    }
    const da = a.distanciaKm ?? Number.POSITIVE_INFINITY;
    const db = b.distanciaKm ?? Number.POSITIVE_INFINITY;
    return da - db;
  }

  private escolherCandidatos(
    algoritmo: string,
    elegiveis: { motorista: Motorista; distanciaKm: number | null }[],
    metodos: Record<string, any>,
    params: DispatchResolveParams,
    prio?: PrioridadeNivel | null,
  ): string[] {
    switch (algoritmo) {
      case 'FILA_ROTATIVA': {
        const criterio = String(metodos.filaRotativa?.criterio ?? 'MAIS_TEMPO_SEM_CORRIDA');
        let escolhido: { motorista: Motorista; distanciaKm: number | null };
        if (criterio === 'MENOS_CORRIDAS_DIA') {
          const contagem = params.corridasHojePorMotorista ?? new Map<string, number>();
          escolhido = [...elegiveis].sort((a, b) => (contagem.get(a.motorista.id) ?? 0) - (contagem.get(b.motorista.id) ?? 0))[0];
        } else if (criterio === 'ORDEM_ENTRADA') {
          escolhido = [...elegiveis].sort((a, b) => new Date(a.motorista.createdAt).getTime() - new Date(b.motorista.createdAt).getTime())[0];
        } else if (criterio === 'ALEATORIO') {
          escolhido = elegiveis[Math.floor(Math.random() * elegiveis.length)];
        } else {
          // MAIS_TEMPO_SEM_CORRIDA (default): prioriza quem está há mais tempo sem corrida (ou nunca rodou).
          escolhido = [...elegiveis].sort((a, b) => {
            const aTime = a.motorista.lastRideAt ? new Date(a.motorista.lastRideAt).getTime() : 0;
            const bTime = b.motorista.lastRideAt ? new Date(b.motorista.lastRideAt).getTime() : 0;
            return aTime - bTime;
          })[0];
        }
        return [escolhido.motorista.id];
      }
      case 'INTELIGENTE': {
        // Híbrido: normaliza distância e avaliação numa pontuação combinada.
        const maxDist = Math.max(...elegiveis.map((c) => c.distanciaKm ?? 0), 1);
        const ordenados = [...elegiveis].sort((a, b) => {
          const scoreA = (1 - (a.distanciaKm ?? maxDist) / maxDist) * 0.6 + (Number(a.motorista.rating) / 5) * 0.4;
          const scoreB = (1 - (b.distanciaKm ?? maxDist) / maxDist) * 0.6 + (Number(b.motorista.rating) / 5) * 0.4;
          return scoreB - scoreA;
        });
        return [ordenados[0].motorista.id];
      }
      case 'OFERTA_ABERTA': {
        // Leilão/oferta aberta: convoca os N mais próximos simultaneamente —
        // a corrida pertence a quem aceitar primeiro (ver aceitar(), com trava
        // de concorrência real).
        const max = Number(metodos.ofertaAberta?.maxMotoristas ?? 10);
        const ordenados = [...elegiveis].sort((a, b) => this.compararDistancia(a, b, prio)).slice(0, max);
        return ordenados.map((c) => c.motorista.id);
      }
      case 'PROXIMIDADE':
      default: {
        const ordenados = [...elegiveis].sort((a, b) => this.compararDistancia(a, b, prio));
        return ordenados.length ? [ordenados[0].motorista.id] : [];
      }
    }
  }

  // ─── F2-07 — motorista mais próximo por categoria (ETA de chegada) ──────
  // Para a lista de categorias do app: a distância (km) do motorista ONLINE
  // mais próximo de cada categoria (veículo ATIVO da categoria, motorista
  // ATIVO, não ocupado, ping recente), dentro do raio máximo efetivo da
  // categoria. É uma prévia — o despacho real (resolve) aplica todas as
  // exceções na hora do pedido. Sem motorista no raio → null (o app mostra
  // "sem motoristas por perto", nunca um tempo inventado). Sem o provider de
  // proximidade (testes unitários do motor) devolve tudo null.
  async motoristaMaisProximoPorCategoria(params: {
    tenantId: string; origemLat: number; origemLng: number; categoriaIds: string[]; ocupados: Set<string>;
  }): Promise<Map<string, number | null>> {
    const resultado = new Map<string, number | null>(params.categoriaIds.map((id) => [id, null]));
    if (!this.buscaProximidade || params.categoriaIds.length === 0) return resultado;

    // Com a progressão ligada, a categoria vem do que foi LIBERADO ao
    // motorista (não só do veículo) — então parte de todos os veículos ativos
    // do tenant e resolve as categorias de cada motorista como o resolve().
    const progressaoLigada = this.progressao ? (await this.progressao.politicaEfetiva(params.tenantId).catch(() => null))?.ativo === true : false;
    const veiculos = await this.veiculoRepo.find({
      where: progressaoLigada
        ? { tenantId: params.tenantId, status: VeiculoStatus.ATIVO }
        : { tenantId: params.tenantId, status: VeiculoStatus.ATIVO, serviceCategoryId: In(params.categoriaIds) },
    });
    const motoristaIds = [...new Set(veiculos.map((v) => v.motoristaId))].filter((id) => !!id && !params.ocupados.has(id));
    if (motoristaIds.length === 0) return resultado;
    const categoriasProgressao = progressaoLigada
      ? await this.progressao!.categoriasDespachaveis(params.tenantId, motoristaIds, veiculos).catch(() => null)
      : null;
    const motoristas = await this.motoristaRepo.find({
      where: { id: In(motoristaIds), tenantId: params.tenantId, status: In(STATUS_APTOS) },
    });
    const aptos = new Set(motoristas.filter((m) => disponivelPeloStatusOnline(m.onlineStatus, true)).map((m) => m.id));
    if (aptos.size === 0) return resultado;

    const raios = new Map<string, number>(await Promise.all(params.categoriaIds.map(async (id) =>
      [id, (await this.resolveEffectiveDispatchConfig(params.tenantId, id)).raioMaximoKm] as [string, number])));
    const distancias = await this.buscaProximidade.distanciasNoRaio({
      tenantId: params.tenantId, lat: params.origemLat, lng: params.origemLng,
      raioKm: Math.max(...raios.values()), motoristaIds: [...aptos], desde: new Date(Date.now() - ONLINE_POR_PING_MS),
    }).catch((err: Error) => {
      this.logger.warn(`Prévia de proximidade por categoria falhou (${this.buscaProximidade?.nome}): ${err.message}`);
      return new Map<string, number>();
    });

    const pares: Array<[string, string]> = categoriasProgressao
      ? [...aptos].flatMap((mid) => [...(categoriasProgressao.get(mid) ?? [])].map((cid) => [mid, cid] as [string, string]))
      : veiculos.filter((v) => v.serviceCategoryId).map((v) => [v.motoristaId, v.serviceCategoryId as string] as [string, string]);
    for (const [motoristaId, categoriaId] of pares) {
      if (!aptos.has(motoristaId) || !resultado.has(categoriaId)) continue;
      const km = distancias.get(motoristaId);
      if (km == null || km > (raios.get(categoriaId) ?? 0)) continue;
      const atual = resultado.get(categoriaId);
      if (atual == null || km < atual) resultado.set(categoriaId, km);
    }
    return resultado;
  }

  // ─── Matching real (Gate Enterprise) ────────────────────────────────────
  // `resolve()` é o motor de fato: busca motoristas elegíveis (status ATIVO +
  // ping recente via TrackingService, salvo exigeOnline=false + sem bloqueio
  // administrativo + não ocupados em outra corrida + as 7 exceções
  // operacionais REALMENTE aplicadas, não só declaradas), aplica o método
  // efetivo pra cascata Categoria→Tenant→Rede e devolve quem foi convocado.
  // Honestidade: sem app mobile ainda enviando ping real (ver doc/ROADMAP.md),
  // `getDriverPositions` sempre devolve lista vazia hoje — o motor está pronto
  // e é chamado de verdade a cada corrida, mas não "inventa" motorista online
  // que não existe. FAVORITO/ESPECIFICO não têm modelagem de motorista
  // preferido/solicitado em NENHUMA entidade do produto — em vez de fabricar
  // uma substituta (a versão anterior deste método rotulava um "sort por
  // avaliação" de FAVORITO, o que é simplesmente falso), caem IMEDIATAMENTE
  // no algoritmo real configurado como fallback (ver `algoritmoAplicado` no
  // retorno).
  async resolve(params: DispatchResolveParams): Promise<DispatchResolveResult> {
    const pararTimer = this.metricsService.startDispatchResolve();
    try {
      const resultado = await this.resolveSemMetricas(params);
      this.metricsService.observeDispatchConvocados(resultado.convocados.length);
      return resultado;
    } finally {
      pararTimer();
    }
  }

  private async resolveSemMetricas(params: DispatchResolveParams): Promise<DispatchResolveResult> {
    const cfg = await this.resolveEffectiveDispatchConfig(params.tenantId, params.categoriaId);
    const [excecoes, metodos] = await Promise.all([this.getExcecoes(params.tenantId), this.getMetodos(params.tenantId)]);
    const metodo = cfg.metodo;
    // Nunca deixa um raioAtualKm explícito (job de expansão) ultrapassar o
    // teto efetivo da cascata — defesa em profundidade, mesmo o job já
    // respeitando raioMaximoKm ao calcular a próxima onda.
    const raioAtual = Math.min(params.raioAtualKm ?? cfg.raioInicialKm, cfg.raioMaximoKm);

    const online = await this.trackingService.getDriverPositions(
      { role: Role.MASTER_ADMIN, tenantId: undefined },
      params.tenantId,
    );
    const posicaoPorMotorista = new Map(
      online.filter((o) => o.onlineSinceMinutes !== null).map((o) => [o.driverId, o]),
    );

    const exigeOnline = excecoes.exigeOnline !== false;
    if (exigeOnline && posicaoPorMotorista.size === 0) {
      this.logger.log(`Dispatch tenant=${params.tenantId}: nenhum motorista com ping recente — sem candidato pra convocar (método ${metodo}).`);
      return { metodo, algoritmoAplicado: metodo, convocados: [] };
    }

    // exigeOnline=false: não exige ping recente pra ENTRAR na lista (ainda
    // assim só ATIVO/aprovado/sem bloqueio) — motoristas sem posição
    // conhecida ficam sem distância calculável (tratados como "dentro do
    // raio" — ver distanciaKm null abaixo — e no fim da ordenação por
    // proximidade, nunca excluídos só por falta de GPS).
    const candidatosRepo = exigeOnline
      ? await this.motoristaRepo.find({ where: { id: In([...posicaoPorMotorista.keys()]), tenantId: params.tenantId, status: In(STATUS_APTOS) } })
      : await this.motoristaRepo.find({ where: { tenantId: params.tenantId, status: In(STATUS_APTOS) } });

    const ocupados = params.ocupados ?? new Set<string>();
    const excluidos = params.excluirIds ?? new Set<string>();
    const candidatosIds = candidatosRepo.map((m) => m.id);

    // Split 2 — Card de Oferta de Corrida: matchDriverCategories()/
    // matchDriverServices(). Duas consultas em lote (não N+1) construindo um
    // Set por motorista — categoria vem do veículo ATIVO vinculado
    // (Veiculo.serviceCategoryId, mesma coluna preenchida no autocadastro),
    // serviços vêm dos vínculos reais já homologados (driver_service_options).
    // O mesmo lote de veículos ATIVOS também resolve `exigeVeiculoAprovado`.
    const [veiculosAtivos, servicosVinculados] = candidatosIds.length > 0
      ? await Promise.all([
        this.veiculoRepo.find({ where: { motoristaId: In(candidatosIds), status: VeiculoStatus.ATIVO } }),
        this.driverServiceOptionRepo.find({ where: { driverId: In(candidatosIds), active: true } }),
      ])
      : [[], []];
    const categoriasPorMotorista = new Map<string, Set<string>>();
    const veiculoAtivoPorMotorista = new Set<string>();
    const veiculoPorMotorista = new Map<string, Veiculo>();
    for (const v of veiculosAtivos) {
      veiculoAtivoPorMotorista.add(v.motoristaId);
      if (!veiculoPorMotorista.has(v.motoristaId)) veiculoPorMotorista.set(v.motoristaId, v);
      if (!v.serviceCategoryId) continue;
      if (!categoriasPorMotorista.has(v.motoristaId)) categoriasPorMotorista.set(v.motoristaId, new Set());
      categoriasPorMotorista.get(v.motoristaId)!.add(v.serviceCategoryId);
    }

    // Progressão de motoristas — com a progressão ligada no tenant, quem pode
    // atender cada categoria são as categorias LIBERADAS ao motorista
    // (motorista_categorias ATIVA/AVISO com recebimento ligado) que o veículo
    // dele atende. Desligada (null) → regra antiga: a categoria do veículo.
    // Falha na consulta nunca derruba o despacho: cai na regra antiga.
    const categoriasProgressao = this.progressao && candidatosIds.length > 0
      ? await this.progressao.categoriasDespachaveis(params.tenantId, candidatosIds, veiculosAtivos).catch((err: Error) => {
        this.logger.warn(`Progressão indisponível no despacho — usando a categoria do veículo: ${err.message}`);
        return null;
      })
      : null;
    const categoriasElegiveis = categoriasProgressao ?? categoriasPorMotorista;

    // Gate Final (Achado C) — Elegibilidade real dos Serviços Personalizados
    // solicitados nesta corrida. `tenantId` no `find()` é defesa em
    // profundidade (mesmo raciocínio do Achado A do motor de tarifa): um id
    // de serviço de outro tenant nunca deveria influenciar quem é convocado
    // aqui. Só os serviços com "Bloquear Despacho Incompatível" (Regras
    // Operacionais) realmente ligado viram filtro obrigatório — ver
    // `servicoBloqueiaDespachoIncompativel`.
    const servicosSolicitados = params.serviceOptionIds?.length
      ? (await this.customServiceRepo.find({ where: { id: In(params.serviceOptionIds), tenantId: params.tenantId } }))
        .filter((s) => servicoBloqueiaDespachoIncompativel(s))
      : [];
    const servicosPorMotorista = new Map<string, Set<string>>();
    for (const s of servicosVinculados) {
      if (!servicosPorMotorista.has(s.driverId)) servicosPorMotorista.set(s.driverId, new Set());
      servicosPorMotorista.get(s.driverId)!.add(s.serviceOptionId);
    }

    // Exceções Operacionais — Gate Enterprise: as 4 abaixo eram só
    // persistidas, nunca lidas por nenhum fluxo. `exigeCnhValida` já tinha
    // sido corrigido num pass anterior (M-17). `exigeAprovado`/
    // `semBloqueiosAdministrativos`/`semSuspensaoOperacional` continuam
    // redundantes com — não uma lacuna de — `status IN (ATIVO)` (travadas em
    // `true` em updateExcecoes(), ver lá o porquê). `permiteCorridaDurantePausa`
    // segue sem efeito: não existe estado de "pausa programada" em nenhuma
    // entidade do produto (ver comentário em UpdateExcecoesDto).
    //
    // `exigeVeiculoAprovado`: NÃO é redundante com ATIVO apesar de
    // `assertDriverEligibility` (MotoristasService) já exigir ≥1 veículo
    // ATIVO pra promover o cadastro — o veículo pode ser desativado DEPOIS
    // (CRLV/seguro/vistoria vencidos) sem que o motorista deixe de ser ATIVO;
    // esta exceção cobre esse drift pós-aprovação (mesmo motivo de M-17 pra
    // CNH). `exigeDocumentacaoValida`: a mesma lógica se aplica — mas ao
    // documento (não ao veículo): `assertDriverEligibility` só garante os
    // documentos obrigatórios do tenant (`driver_document_types`) estarem
    // APROVADOS no momento em que o motorista virou ATIVO; quem controla
    // vencimento (`controlarVencimento`) pode ter um documento aprovado que
    // VENCEU depois (ex.: CRLV/seguro anual) sem reprovação automática
    // nenhuma. `exigeDocumentacaoValida` aqui cobre exatamente esse gap —
    // não reduplica a checagem de "documento nunca enviado/aprovado" (essa já
    // é impossível pra um ATIVO real).
    const exigeCnhValida = excecoes.exigeCnhValida !== false;
    const exigeVeiculoAprovado = excecoes.exigeVeiculoAprovado !== false;
    const exigeDocumentacaoValida = excecoes.exigeDocumentacaoValida !== false;
    const permiteSemFoto = excecoes.permiteCorridaSemFotoAprovada === true;
    const agora = new Date();

    // Achado C — `documentacaoObrigatoria` de um Serviço Personalizado vale
    // mesmo com a exceção operacional geral `exigeDocumentacaoValida`
    // desligada pro tenant: é um requisito do SERVIÇO, não do tenant.
    const exigeDocsPorServico = servicosSolicitados.some((s) => (s.config as any)?.compatibilidade?.documentacaoObrigatoria === true);
    const comDocumentoVencido = new Set<string>();
    if ((exigeDocumentacaoValida || exigeDocsPorServico) && candidatosIds.length > 0) {
      const tiposComVencimento = await this.driverDocumentTypeRepo.find({
        where: { tenantId: params.tenantId, ativo: true, obrigatorio: true, controlarVencimento: true },
      });
      if (tiposComVencimento.length > 0) {
        const docsAprovados = await this.driverDocumentRepo.find({
          where: { motoristaId: In(candidatosIds), tipoDocumentoId: In(tiposComVencimento.map((t) => t.id)), status: DriverDocumentStatus.APROVADO },
        });
        for (const d of docsAprovados) {
          if (d.validade && new Date(d.validade) < agora) comDocumentoVencido.add(d.motoristaId);
        }
      }
    }

    // DIA-02 — modalidade por diária (DAILY_FEE/HYBRID) sem a diária de hoje
    // paga (fuso do tenant) nunca recebe oferta, mesmo online: o servidor não
    // confia no bloqueio do app.
    const semDiariaPaga = this.diariaElegibilidade && candidatosIds.length > 0
      ? await this.diariaElegibilidade.semDiariaPagaHoje(params.tenantId, candidatosIds)
      : new Set<string>();

    const preElegiveis = (excecoes.permiteMultiplasCorridasSimultaneas ? candidatosRepo : candidatosRepo.filter((m) => !ocupados.has(m.id)))
      .filter((m) => disponivelPeloStatusOnline(m.onlineStatus, exigeOnline))
      .filter((m) => !excluidos.has(m.id))
      .filter((m) => !semDiariaPaga.has(m.id))
      .filter((m) => !exigeCnhValida || !m.cnhExpiry || new Date(m.cnhExpiry) >= agora)
      .filter((m) => !exigeVeiculoAprovado || veiculoAtivoPorMotorista.has(m.id))
      .filter((m) => !comDocumentoVencido.has(m.id))
      .filter((m) => permiteSemFoto || !!m.profilePhotoUrl)
      .filter((m) => matchDriverCategories(categoriasElegiveis.get(m.id) ?? new Set(), params.categoriaId))
      .filter((m) => matchDriverServices(servicosPorMotorista.get(m.id) ?? new Set(), params.serviceOptionIds))
      .filter((m) => servicosSolicitados.every((s) =>
        motoristaAtendeElegibilidade(s, m, veiculoPorMotorista.get(m.id) ?? null, comDocumentoVencido.has(m.id), agora),
      ));

    // D9 — o raio é decidido no Postgres (ST_DWithin/earth_box + GIST, ver
    // busca-proximidade.ts) para quem tem posição recente; sem o provider
    // (testes unitários do motor) cai no haversine em memória de antes.
    const origemConhecida = params.origemLat != null && params.origemLng != null;
    const comPosicao = preElegiveis.filter((m) => posicaoPorMotorista.has(m.id)).map((m) => m.id);
    // Falha da consulta (extensão removida, índice em manutenção) nunca derruba
    // o despacho: cai no haversine em memória, com aviso no log.
    const distanciasDb = this.buscaProximidade && origemConhecida && comPosicao.length > 0
      ? await this.buscaProximidade.distanciasNoRaio({
        tenantId: params.tenantId, lat: Number(params.origemLat), lng: Number(params.origemLng),
        raioKm: raioAtual, motoristaIds: comPosicao, desde: new Date(Date.now() - ONLINE_POR_PING_MS),
      }).catch((err: Error) => {
        this.logger.warn(`Busca de proximidade no banco falhou (${this.buscaProximidade?.nome}) — usando haversine: ${err.message}`);
        return null;
      })
      : null;
    const elegiveis = preElegiveis
      .map((m) => {
        const pos = posicaoPorMotorista.get(m.id);
        let distanciaKm: number | null;
        if (!pos) distanciaKm = null;
        else if (!origemConhecida) distanciaKm = 0;
        else if (distanciasDb) distanciaKm = distanciasDb.has(m.id) ? distanciasDb.get(m.id)! : Number.POSITIVE_INFINITY;
        else distanciaKm = haversineKm(Number(params.origemLat), Number(params.origemLng), Number(pos.lat), Number(pos.lng));
        return { motorista: m, distanciaKm };
      })
      .filter((c) => c.distanciaKm === null || c.distanciaKm <= raioAtual);

    if (elegiveis.length === 0) return { metodo, algoritmoAplicado: metodo, convocados: [] };

    let algoritmoAplicado = metodo;
    if (metodo === 'FAVORITO') {
      algoritmoAplicado = String(metodos.favorito?.aposTempoEsgotado ?? 'OFERTA_ABERTA');
    } else if (metodo === 'ESPECIFICO') {
      // Sem vínculo de "motorista específico solicitado" em nenhuma Corrida
      // hoje (a atribuição manual real é feita por fora, via aceitar() —
      // Matriz sempre pode, Franquia quando `especifico.permiteFranquia`,
      // ver updateMetodos()/upsertCategoryRule()) — resolve() não pode
      // convocar quem não foi pedido; cai pro comportamento mais
      // conservador (Proximidade) em vez de fingir uma escolha "específica".
      algoritmoAplicado = 'PROXIMIDADE';
    }

    const prioridade = this.progressao && ['PROXIMIDADE', 'OFERTA_ABERTA'].includes(algoritmoAplicado) && elegiveis.length > 1
      ? await this.progressao.prioridades(params.tenantId, elegiveis.map((e) => e.motorista.id)).catch(() => null)
      : null;
    const convocados = this.escolherCandidatos(algoritmoAplicado, elegiveis, metodos, params, prioridade);
    return { metodo, algoritmoAplicado, convocados };
  }

  private audit(tenantId: string | null, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action, resource: 'dispatch', resourceId });
  }

  private async findOrCreateSettings(tenantId: string | null): Promise<DispatchSettings> {
    const existente = await this.settingsRepo.findOne({ where: { tenantId: tenantId === null ? IsNull() : tenantId } });
    if (existente) return existente;
    return this.settingsRepo.save(this.settingsRepo.create({ tenantId, metodos: null, raio: null, excecoes: null, gerais: null }));
  }

  // Quem pode acionar o método ESPECIFICO (tenta setá-lo como metodoAtivo do
  // tenant OU como método de uma regra de categoria) — gate real dos 2
  // toggles "Quem pode utilizar" da tela Métodos de Distribuição (Franquia/
  // Matriz). Gate Final Enterprise (2ª passagem): removido o 3º toggle
  // `permiteCentralAtendimento` que existia aqui antes — causa raiz não era
  // só "SUPPORT_ADMIN sem rota", era que esta função nunca teve um branch
  // pra essa role em primeiro lugar (mesmo se DISPATCH_ROLES ganhasse
  // SUPPORT_ADMIN, o ternário abaixo cairia direto no `false`); e mesmo
  // integrando o branch, SUPPORT_ADMIN não tem entrada nenhuma no menu de
  // Central de Despacho no frontend nem em nenhuma outra tela de despacho —
  // não existe caminho de produto real pra essa capacidade. Removido campo,
  // DTO e UI em vez de inventar uma superfície de autorização nova sem
  // requisito de produto por trás. `permiteCorridaDurantePausa` reconfirmado
  // na mesma passagem: sem estado de pausa programada em nenhuma entidade,
  // segue corretamente sem efeito (ver excecoes/index.tsx).
  private assertPodeUsarEspecifico(especificoCfg: Record<string, any> | undefined, requesterRole: Role): void {
    const cfg = especificoCfg ?? DEFAULT_METODOS.especifico;
    const permitido = MASTER_ROLES.includes(requesterRole)
      ? cfg.permiteMatriz !== false
      : [Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE].includes(requesterRole)
        ? cfg.permiteFranquia !== false
        : false;
    if (!permitido) {
      throw new ForbiddenException('Seu papel não está autorizado a usar o método Motorista Específico (ver Métodos de Distribuição → Quem pode utilizar).');
    }
  }

  // ─── Métodos de Distribuição ────────────────────────────────────────────

  async getMetodos(tenantId: string | null): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    return mesclarMetodos(row.metodos);
  }

  async updateMetodos(tenantId: string | null, payload: UpdateMetodosDto, userId?: string, requesterRole?: Role): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    const novo = mesclarMetodos({ ...mesclarMetodos(row.metodos), ...payload });
    if (novo.metodoAtivo === 'ESPECIFICO' && requesterRole) {
      this.assertPodeUsarEspecifico(novo.especifico, requesterRole);
    }
    await this.settingsRepo.update(row.id, { metodos: novo as any });
    await this.audit(tenantId, userId, 'DISPATCH_METODOS_EDICAO', row.id);
    return novo;
  }

  // ─── Raio de Atendimento ─────────────────────────────────────────────────

  async getRaio(tenantId: string | null): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    // `pick` também descarta as chaves legadas removidas neste gate
    // (pararAoAtingirMaximo/ignorarIndisponiveis) que ainda vivam na linha.
    return pick(row.raio, DEFAULT_RAIO);
  }

  async updateRaio(tenantId: string | null, payload: UpdateRaioDto, userId?: string): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    const novo = { ...DEFAULT_RAIO, ...row.raio, ...payload };
    await this.settingsRepo.update(row.id, { raio: novo as any });
    await this.audit(tenantId, userId, 'DISPATCH_RAIO_EDICAO', row.id);
    return novo;
  }

  // ─── Exceções Operacionais ───────────────────────────────────────────────

  async getExcecoes(tenantId: string | null): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    const merged = { ...DEFAULT_EXCECOES, ...row.excecoes };
    for (const chave of EXCECOES_TRAVADAS_EM_TRUE) merged[chave] = true;
    return merged;
  }

  async updateExcecoes(tenantId: string | null, payload: UpdateExcecoesDto, userId?: string): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    const novo: Record<string, any> = { ...DEFAULT_EXCECOES, ...row.excecoes, ...payload };
    // Portões de segurança não-desativáveis — ver EXCECOES_TRAVADAS_EM_TRUE.
    // Uma tentativa de desligar não é rejeitada com 400 (a tela sempre manda
    // o objeto inteiro de volta no PATCH, inclusive esses 3 campos) — é
    // silenciosamente forçada de volta a `true`, e o valor persistido reflete
    // isso (a tela lê de volta o que foi realmente salvo).
    for (const chave of EXCECOES_TRAVADAS_EM_TRUE) novo[chave] = true;
    await this.settingsRepo.update(row.id, { excecoes: novo as any });
    await this.audit(tenantId, userId, 'DISPATCH_EXCECOES_EDICAO', row.id);
    return novo;
  }

  // ─── Configurações Gerais ────────────────────────────────────────────────

  async getGerais(tenantId: string | null): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    return { ...DEFAULT_GERAIS, ...row.gerais };
  }

  async updateGerais(tenantId: string | null, payload: UpdateGeraisDto, userId?: string): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    const novo = { ...DEFAULT_GERAIS, ...row.gerais, ...payload };
    await this.settingsRepo.update(row.id, { gerais: novo as any });
    await this.audit(tenantId, userId, 'DISPATCH_GERAIS_EDICAO', row.id);
    return novo;
  }

  // ─── Regras por Categoria ────────────────────────────────────────────────

  async listCategoryRules(tenantId: string | null, categorias: { id: string; name: string }[]): Promise<any[]> {
    const salvas = await this.ruleRepo.find({ where: { tenantId: tenantId === null ? IsNull() : tenantId } });
    const porCategoria = new Map(salvas.map((r) => [r.categoriaId, r]));
    return categorias.map((c) => {
      const r = porCategoria.get(c.id);
      return r
        ? { categoriaId: c.id, categoriaNome: c.name, metodo: r.metodo, tempoAceiteSeg: r.tempoAceiteSeg, raioInicialKm: Number(r.raioInicialKm), raioMaximoKm: Number(r.raioMaximoKm), expansaoAutomatica: r.expansaoAutomatica, ativo: r.ativo }
        : { categoriaId: c.id, categoriaNome: c.name, metodo: 'OFERTA_ABERTA', tempoAceiteSeg: 15, raioInicialKm: 3, raioMaximoKm: 10, expansaoAutomatica: true, ativo: true };
    });
  }

  // Gate Enterprise — Critério 8 (IDOR/mass assignment): antes, `dto: any`
  // era espalhado direto em `.save({...existente, ...dto})` — um `id`/
  // `tenantId` no corpo sequestrava o save() do TypeORM (upsert por PK) pra
  // sobrescrever a linha de OUTRO tenant. Agora `dto` é um DTO tipado sem
  // `id`/`tenantId` (o ValidationPipe global com `forbidNonWhitelisted`
  // rejeita esses campos com 400 antes mesmo de chegar aqui) e o objeto
  // gravado é montado campo a campo, nunca por spread direto do payload.
  async upsertCategoryRule(tenantId: string | null, dto: UpsertCategoryRuleDto, userId?: string, requesterRole?: Role): Promise<DispatchCategoryRule> {
    if (dto.metodo === 'ESPECIFICO' && requesterRole) {
      this.assertPodeUsarEspecifico((await this.getMetodos(tenantId)).especifico, requesterRole);
    }
    const existente = await this.ruleRepo.findOne({ where: { tenantId: tenantId === null ? IsNull() : tenantId, categoriaId: dto.categoriaId } });
    const campos = {
      categoriaId: dto.categoriaId, metodo: dto.metodo, tempoAceiteSeg: dto.tempoAceiteSeg,
      raioInicialKm: dto.raioInicialKm, raioMaximoKm: dto.raioMaximoKm, expansaoAutomatica: dto.expansaoAutomatica, ativo: dto.ativo,
    };
    const salvo = existente
      ? await this.ruleRepo.save({ ...existente, ...campos })
      : await this.ruleRepo.save(this.ruleRepo.create({ ...campos, tenantId }));
    await this.audit(tenantId, userId, 'DISPATCH_REGRA_CATEGORIA_EDICAO', dto.categoriaId);
    return salvo;
  }

  // ─── Modelos Operacionais ────────────────────────────────────────────────

  async listModels(tenantId: string | null): Promise<DispatchModel[]> {
    const existentes = await this.modelRepo.find({ where: { tenantId: tenantId === null ? IsNull() : tenantId }, order: { criadoEm: 'ASC' } });
    if (existentes.length > 0) return existentes;
    const seeds = modelosPadrao(tenantId).map((s) => this.modelRepo.create(s));
    return this.modelRepo.save(seeds);
  }

  async createModel(tenantId: string | null, dto: CreateModelDto, userId?: string): Promise<DispatchModel> {
    if (!METODOS_VALIDOS.includes(dto.metodoPrincipal as any)) throw new BadRequestException('Método principal inválido');
    // Mesmo cuidado do upsertCategoryRule: campos explícitos, nunca spread
    // cego de `dto` — `id`/`tenantId`/`padrao` nunca vêm do corpo.
    const novo = await this.modelRepo.save(this.modelRepo.create({
      nome: dto.nome, descricao: dto.descricao ?? null, metodoPrincipal: dto.metodoPrincipal, configuracoes: dto.configuracoes,
      tenantId, padrao: false,
    }));
    await this.audit(tenantId, userId, 'DISPATCH_MODELO_CRIACAO', novo.id);
    return novo;
  }

  // Critério 5 do Gate Enterprise — mesma checagem de posse de removeModel
  // (ADMIN_ROLES bypassa, senão o tenant do requester tem que bater); modelo
  // padrão não pode ser editado pela mesma razão de não poder ser removido —
  // é a biblioteca de referência da plataforma, não um rascunho de tenant.
  async updateModel(id: string, dto: UpdateModelDto, requester: RequestingUser): Promise<DispatchModel> {
    const modelo = await this.modelRepo.findOne({ where: { id } });
    if (!modelo) throw new NotFoundException('Modelo não encontrado');
    if (!ADMIN_ROLES.includes(requester.role) && modelo.tenantId !== (requester.tenantId ?? null)) {
      throw new ForbiddenException('Acesso negado a modelo de outro tenant');
    }
    if (modelo.padrao) throw new ForbiddenException('Modelos padrão da plataforma não podem ser editados.');
    if (dto.metodoPrincipal === 'ESPECIFICO' || dto.configuracoes?.metodoAtivo === 'ESPECIFICO') {
      this.assertPodeUsarEspecifico((dto.configuracoes?.especifico ?? modelo.configuracoes?.especifico), requester.role);
    }
    const atualizado = await this.modelRepo.save({
      ...modelo,
      nome: dto.nome ?? modelo.nome,
      descricao: dto.descricao ?? modelo.descricao,
      metodoPrincipal: dto.metodoPrincipal ?? modelo.metodoPrincipal,
      configuracoes: dto.configuracoes ?? modelo.configuracoes,
    });
    await this.audit(modelo.tenantId, requester.sub, 'DISPATCH_MODELO_EDICAO', id);
    return atualizado;
  }

  async removeModel(id: string, requester: RequestingUser): Promise<void> {
    const modelo = await this.modelRepo.findOne({ where: { id } });
    if (!modelo) throw new NotFoundException('Modelo não encontrado');
    if (!ADMIN_ROLES.includes(requester.role) && modelo.tenantId !== (requester.tenantId ?? null)) {
      throw new ForbiddenException('Acesso negado a modelo de outro tenant');
    }
    if (modelo.padrao) throw new ForbiddenException('Modelos padrão da plataforma não podem ser removidos.');
    await this.modelRepo.delete(id);
    await this.audit(modelo.tenantId, requester.sub, 'DISPATCH_MODELO_EXCLUSAO', id);
  }

  // Gate Enterprise — Critério 8 (IDOR CRÍTICO): antes, applyModel(tenantId,
  // id, userId) buscava o modelo só por `id`, SEM checar a quem ele
  // pertence — uma franquia podia aplicar (e assim exfiltrar o conteúdo de)
  // o modelo salvo de OUTRA franquia só sabendo/adivinhando o UUID, mesmo
  // sem nunca ter permissão de leitura sobre ele. `removeModel` já fazia
  // essa checagem (ADMIN_ROLES bypassa, senão `modelo.tenantId` tem que
  // bater com o tenant do requester); `applyModel` ficou inconsistente e
  // sem a mesma proteção. Modelos de REDE (tenantId null, inclusive os 5
  // padrão semeados) continuam aplicáveis por qualquer tenant — são a
  // biblioteca pública da plataforma, não pertencem a uma franquia.
  async applyModel(tenantId: string | null, id: string, userId: string | undefined, requester: RequestingUser): Promise<Record<string, any>> {
    const modelo = await this.modelRepo.findOne({ where: { id } });
    if (!modelo) throw new NotFoundException('Modelo não encontrado');
    if (modelo.tenantId !== null && !ADMIN_ROLES.includes(requester.role) && modelo.tenantId !== (requester.tenantId ?? null)) {
      throw new ForbiddenException('Acesso negado a modelo de outro tenant');
    }
    if (modelo.configuracoes?.metodoAtivo === 'ESPECIFICO') {
      this.assertPodeUsarEspecifico(modelo.configuracoes?.especifico, requester.role);
    }
    const resultado = await this.updateMetodos(tenantId, modelo.configuracoes as UpdateMetodosDto, userId, requester.role);
    await this.audit(tenantId, userId, 'DISPATCH_MODELO_APLICADO', id);
    return resultado;
  }
}
