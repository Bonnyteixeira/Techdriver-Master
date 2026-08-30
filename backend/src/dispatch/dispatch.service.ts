import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { DispatchSettings } from './entities/dispatch-settings.entity';
import { DispatchCategoryRule } from './entities/dispatch-category-rule.entity';
import { DispatchModel } from './entities/dispatch-model.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import { Motorista, MotoristaSatus } from '../motoristas/entities/motorista.entity';
import { DriverServiceOption } from '../motoristas/entities/driver-service-option.entity';
import { Veiculo, VeiculoStatus } from '../veiculos/entities/veiculo.entity';
import { TrackingService } from '../tracking/tracking.service';
import { haversineKm } from '../common/utils/haversine.util';

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

const aplicabilidadeVazia = () => ({ tipo: 'TODAS', categoriaIds: [] as string[] });

const DEFAULT_METODOS = {
  metodoAtivo: 'OFERTA_ABERTA',
  ofertaAberta: { ativo: true, categoriasAplicaveis: aplicabilidadeVazia(), maxMotoristas: 10, tempoAceiteSeg: 15, expandirAutomaticamente: true, intervaloExpansaoSeg: 10, raioMaximoKm: 10 },
  proximidade: { categoriasAplicaveis: aplicabilidadeVazia(), raioInicialKm: 2, tempoAceiteSeg: 15, expandirAutomaticamente: true, incrementoRaioKm: 1, raioMaximoKm: 8 },
  filaRotativa: { categoriasAplicaveis: aplicabilidadeVazia(), criterio: 'MAIS_TEMPO_SEM_CORRIDA' },
  favorito: { ativo: false, categoriasAplicaveis: aplicabilidadeVazia(), tempoPrioridadeSeg: 30, aposTempoEsgotado: 'OFERTA_ABERTA' },
  especifico: { categoriasAplicaveis: aplicabilidadeVazia(), permiteCentralAtendimento: true, permiteFranquia: true, permiteMatriz: true },
  inteligente: { categoriasAplicaveis: aplicabilidadeVazia() },
};

const DEFAULT_RAIO = {
  raioInicialKm: 3, raioMaximoKm: 10, incrementoKm: 1, tempoEntreExpansoesSeg: 10,
  expandirAteEncontrar: true, pararAoAtingirMaximo: true, ignorarIndisponiveis: true,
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

// Mescla com os defaults em todos os níveis — protege contra configs salvas antes da
// introdução de um campo novo (mesma função do mock original).
function mesclarMetodos(salvo: Record<string, any> | null | undefined): Record<string, any> {
  if (!salvo) return DEFAULT_METODOS;
  return {
    metodoAtivo: salvo.metodoAtivo ?? DEFAULT_METODOS.metodoAtivo,
    ofertaAberta: { ...DEFAULT_METODOS.ofertaAberta, ...salvo.ofertaAberta, categoriasAplicaveis: salvo.ofertaAberta?.categoriasAplicaveis ?? aplicabilidadeVazia() },
    proximidade: { ...DEFAULT_METODOS.proximidade, ...salvo.proximidade, categoriasAplicaveis: salvo.proximidade?.categoriasAplicaveis ?? aplicabilidadeVazia() },
    filaRotativa: { ...DEFAULT_METODOS.filaRotativa, ...salvo.filaRotativa, categoriasAplicaveis: salvo.filaRotativa?.categoriasAplicaveis ?? aplicabilidadeVazia() },
    favorito: { ...DEFAULT_METODOS.favorito, ...salvo.favorito, categoriasAplicaveis: salvo.favorito?.categoriasAplicaveis ?? aplicabilidadeVazia() },
    especifico: { ...DEFAULT_METODOS.especifico, ...salvo.especifico, categoriasAplicaveis: salvo.especifico?.categoriasAplicaveis ?? aplicabilidadeVazia() },
    inteligente: { ...DEFAULT_METODOS.inteligente, ...salvo.inteligente, categoriasAplicaveis: salvo.inteligente?.categoriasAplicaveis ?? aplicabilidadeVazia() },
  };
}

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
}

export interface DispatchResolveResult {
  metodo: string;
  convocados: string[];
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
    private readonly auditLogsService: AuditLogsService,
    private readonly trackingService: TrackingService,
  ) {}

  // ─── Matching real (P3 — hardening) ─────────────────────────────────────
  // Antes desta implementação, `metodos`/`raio`/`excecoes`/modelos existiam só
  // como configuração — nada no fluxo de criação de uma corrida real consultava
  // isso. `resolve()` é o motor de fato: busca motoristas elegíveis (status
  // ATIVO + ping recente via TrackingService + sem bloqueio administrativo +
  // não ocupados em outra corrida), aplica o método configurado pro tenant
  // (ou pela regra da categoria, se houver) e devolve quem foi convocado —
  // 1 motorista pros métodos determinísticos (Proximidade/Rodízio/Prioridade/
  // Específico), N motoristas pra Oferta Aberta/Leilão (o primeiro que aceitar
  // via `CorridasService.aceitar()` — agora com trava de concorrência real,
  // ver esse método — leva a corrida).
  // Honestidade: sem app mobile ainda enviando ping real (ver doc/ROADMAP.md),
  // `getDriverPositions` sempre devolve lista vazia hoje — o motor está pronto
  // e é chamado de verdade a cada corrida, mas não "inventa" motorista online
  // que não existe. `ESPECIFICO`/`FAVORITO` não têm modelagem de motorista
  // preferido por passageiro ainda — caem no fallback de proximidade,
  // documentado abaixo, em vez de fingir uma escolha que não existe.
  async resolve(params: DispatchResolveParams): Promise<DispatchResolveResult> {
    const [metodos, raio, excecoes] = await Promise.all([
      this.getMetodos(params.tenantId),
      this.getRaio(params.tenantId),
      this.getExcecoes(params.tenantId),
    ]);

    let metodo = String(metodos.metodoAtivo ?? 'OFERTA_ABERTA');
    if (params.categoriaId) {
      const regra = await this.ruleRepo.findOne({ where: { tenantId: params.tenantId, categoriaId: params.categoriaId, ativo: true } });
      if (regra) metodo = regra.metodo;
    }

    const online = await this.trackingService.getDriverPositions(
      { role: Role.MASTER_ADMIN, tenantId: undefined },
      params.tenantId,
    );
    const posicaoPorMotorista = new Map(
      online.filter((o) => o.onlineSinceMinutes !== null).map((o) => [o.driverId, o]),
    );
    if (posicaoPorMotorista.size === 0) {
      this.logger.log(`Dispatch tenant=${params.tenantId}: nenhum motorista com ping recente — sem candidato pra convocar (método ${metodo}).`);
      return { metodo, convocados: [] };
    }

    const candidatosRepo = await this.motoristaRepo.find({
      where: { id: In([...posicaoPorMotorista.keys()]), tenantId: params.tenantId, status: In(STATUS_APTOS) },
    });
    const ocupados = params.ocupados ?? new Set<string>();
    const candidatosIds = candidatosRepo.map((m) => m.id);

    // Split 2 — Card de Oferta de Corrida: matchDriverCategories()/
    // matchDriverServices(). Duas consultas em lote (não N+1) construindo um
    // Set por motorista — categoria vem do veículo ATIVO vinculado
    // (Veiculo.serviceCategoryId, mesma coluna preenchida no autocadastro),
    // serviços vêm dos vínculos reais já homologados (driver_service_options).
    const [veiculosAtivos, servicosVinculados] = candidatosIds.length > 0
      ? await Promise.all([
        this.veiculoRepo.find({ where: { motoristaId: In(candidatosIds), status: VeiculoStatus.ATIVO } }),
        this.driverServiceOptionRepo.find({ where: { driverId: In(candidatosIds), active: true } }),
      ])
      : [[], []];
    const categoriasPorMotorista = new Map<string, Set<string>>();
    for (const v of veiculosAtivos) {
      if (!v.serviceCategoryId) continue;
      if (!categoriasPorMotorista.has(v.motoristaId)) categoriasPorMotorista.set(v.motoristaId, new Set());
      categoriasPorMotorista.get(v.motoristaId)!.add(v.serviceCategoryId);
    }

    // M-17: quando a exceção `exigeCnhValida` está ligada (default), motorista
    // com CNH vencida sai da fila — antes esse flag era só declarativo, sem
    // efeito. O porteiro de aprovação (M-07) já garante que um ATIVO tem CNH
    // no momento da aprovação; aqui cobrimos o vencimento posterior.
    // M-18: `matchDriverCategories` devolve true pra corrida SEM categoria — é
    // comportamento oficial documentado ("ausência de exigência nunca filtra
    // ninguém"); rides reais do app sempre têm categoria (a homologação exige
    // ≥1 categoria ativa). Ver teste dedicado. NÃO é bug do módulo Categorias.
    const exigeCnhValida = excecoes.exigeCnhValida !== false;
    const agora = new Date();
    const elegiveisPorCadastro = new Set(
      candidatosRepo
        .filter((m) => !exigeCnhValida || !m.cnhExpiry || new Date(m.cnhExpiry) >= agora)
        .map((m) => m.id),
    );
    const servicosPorMotorista = new Map<string, Set<string>>();
    for (const s of servicosVinculados) {
      if (!servicosPorMotorista.has(s.driverId)) servicosPorMotorista.set(s.driverId, new Set());
      servicosPorMotorista.get(s.driverId)!.add(s.serviceOptionId);
    }

    const elegiveis = (excecoes.permiteMultiplasCorridasSimultaneas ? candidatosRepo : candidatosRepo.filter((m) => !ocupados.has(m.id)))
      .filter((m) => elegiveisPorCadastro.has(m.id))
      .filter((m) => matchDriverCategories(categoriasPorMotorista.get(m.id) ?? new Set(), params.categoriaId))
      .filter((m) => matchDriverServices(servicosPorMotorista.get(m.id) ?? new Set(), params.serviceOptionIds))
      .map((m) => {
        const pos = posicaoPorMotorista.get(m.id)!;
        const distanciaKm =
          params.origemLat != null && params.origemLng != null
            ? haversineKm(Number(params.origemLat), Number(params.origemLng), Number(pos.lat), Number(pos.lng))
            : 0;
        return { motorista: m, distanciaKm };
      })
      .filter((c) => c.distanciaKm <= Number(raio.raioMaximoKm ?? 10));

    if (elegiveis.length === 0) return { metodo, convocados: [] };

    switch (metodo) {
      case 'FILA_ROTATIVA': {
        // Rodízio: prioriza quem está há mais tempo sem corrida (ou nunca rodou).
        const ordenados = [...elegiveis].sort((a, b) => {
          const aTime = a.motorista.lastRideAt ? new Date(a.motorista.lastRideAt).getTime() : 0;
          const bTime = b.motorista.lastRideAt ? new Date(b.motorista.lastRideAt).getTime() : 0;
          return aTime - bTime;
        });
        return { metodo, convocados: [ordenados[0].motorista.id] };
      }
      case 'FAVORITO': {
        // Prioridade: sem motorista preferido modelado ainda, usa a melhor avaliação.
        const ordenados = [...elegiveis].sort((a, b) => Number(b.motorista.rating) - Number(a.motorista.rating));
        return { metodo, convocados: [ordenados[0].motorista.id] };
      }
      case 'ESPECIFICO': {
        // Sem vínculo de "motorista específico solicitado" na Corrida ainda —
        // fallback honesto pro mais próximo, documentado acima.
        const ordenados = [...elegiveis].sort((a, b) => a.distanciaKm - b.distanciaKm);
        return { metodo, convocados: [ordenados[0].motorista.id] };
      }
      case 'INTELIGENTE': {
        // Híbrido: normaliza distância e avaliação numa pontuação combinada.
        const maxDist = Math.max(...elegiveis.map((c) => c.distanciaKm), 1);
        const ordenados = [...elegiveis].sort((a, b) => {
          const scoreA = (1 - a.distanciaKm / maxDist) * 0.6 + (Number(a.motorista.rating) / 5) * 0.4;
          const scoreB = (1 - b.distanciaKm / maxDist) * 0.6 + (Number(b.motorista.rating) / 5) * 0.4;
          return scoreB - scoreA;
        });
        return { metodo, convocados: [ordenados[0].motorista.id] };
      }
      case 'OFERTA_ABERTA': {
        // Leilão/oferta aberta: convoca os N mais próximos simultaneamente —
        // a corrida pertence a quem aceitar primeiro (ver aceitar(), com trava
        // de concorrência real).
        const max = Number(metodos.ofertaAberta?.maxMotoristas ?? 10);
        const ordenados = [...elegiveis].sort((a, b) => a.distanciaKm - b.distanciaKm).slice(0, max);
        return { metodo, convocados: ordenados.map((c) => c.motorista.id) };
      }
      case 'PROXIMIDADE':
      default: {
        const ordenados = [...elegiveis].sort((a, b) => a.distanciaKm - b.distanciaKm);
        return { metodo, convocados: [ordenados[0].motorista.id] };
      }
    }
  }

  private audit(tenantId: string | null, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action, resource: 'dispatch', resourceId });
  }

  private async findOrCreateSettings(tenantId: string | null): Promise<DispatchSettings> {
    const existente = await this.settingsRepo.findOne({ where: { tenantId: tenantId === null ? IsNull() : tenantId } });
    if (existente) return existente;
    return this.settingsRepo.save(this.settingsRepo.create({ tenantId, metodos: null, raio: null, excecoes: null, gerais: null }));
  }

  // ─── Métodos de Distribuição ────────────────────────────────────────────

  async getMetodos(tenantId: string | null): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    return mesclarMetodos(row.metodos);
  }

  async updateMetodos(tenantId: string | null, payload: Record<string, any>, userId?: string): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    const novo = mesclarMetodos({ ...mesclarMetodos(row.metodos), ...payload });
    await this.settingsRepo.update(row.id, { metodos: novo as any });
    await this.audit(tenantId, userId, 'DISPATCH_METODOS_EDICAO', row.id);
    return novo;
  }

  // ─── Raio de Atendimento ─────────────────────────────────────────────────

  async getRaio(tenantId: string | null): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    return { ...DEFAULT_RAIO, ...row.raio };
  }

  async updateRaio(tenantId: string | null, payload: Record<string, any>, userId?: string): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    const novo = { ...DEFAULT_RAIO, ...row.raio, ...payload };
    await this.settingsRepo.update(row.id, { raio: novo as any });
    await this.audit(tenantId, userId, 'DISPATCH_RAIO_EDICAO', row.id);
    return novo;
  }

  // ─── Exceções Operacionais ───────────────────────────────────────────────

  async getExcecoes(tenantId: string | null): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    return { ...DEFAULT_EXCECOES, ...row.excecoes };
  }

  async updateExcecoes(tenantId: string | null, payload: Record<string, any>, userId?: string): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    const novo = { ...DEFAULT_EXCECOES, ...row.excecoes, ...payload };
    await this.settingsRepo.update(row.id, { excecoes: novo as any });
    await this.audit(tenantId, userId, 'DISPATCH_EXCECOES_EDICAO', row.id);
    return novo;
  }

  // ─── Configurações Gerais ────────────────────────────────────────────────

  async getGerais(tenantId: string | null): Promise<Record<string, any>> {
    const row = await this.findOrCreateSettings(tenantId);
    return { ...DEFAULT_GERAIS, ...row.gerais };
  }

  async updateGerais(tenantId: string | null, payload: Record<string, any>, userId?: string): Promise<Record<string, any>> {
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

  async upsertCategoryRule(tenantId: string | null, dto: { categoriaId: string; metodo: string; tempoAceiteSeg: number; raioInicialKm: number; raioMaximoKm: number; expansaoAutomatica: boolean; ativo: boolean }, userId?: string): Promise<DispatchCategoryRule> {
    const existente = await this.ruleRepo.findOne({ where: { tenantId: tenantId === null ? IsNull() : tenantId, categoriaId: dto.categoriaId } });
    const salvo = existente
      ? await this.ruleRepo.save({ ...existente, ...dto })
      : await this.ruleRepo.save(this.ruleRepo.create({ ...dto, tenantId }));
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

  async createModel(tenantId: string | null, dto: { nome: string; descricao?: string; metodoPrincipal: string; configuracoes: Record<string, any> }, userId?: string): Promise<DispatchModel> {
    const novo = await this.modelRepo.save(this.modelRepo.create({ ...dto, tenantId, padrao: false }));
    await this.audit(tenantId, userId, 'DISPATCH_MODELO_CRIACAO', novo.id);
    return novo;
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

  async applyModel(tenantId: string | null, id: string, userId?: string): Promise<Record<string, any>> {
    const modelo = await this.modelRepo.findOne({ where: { id } });
    if (!modelo) throw new NotFoundException('Modelo não encontrado');
    const resultado = await this.updateMetodos(tenantId, modelo.configuracoes, userId);
    await this.audit(tenantId, userId, 'DISPATCH_MODELO_APLICADO', id);
    return resultado;
  }
}
