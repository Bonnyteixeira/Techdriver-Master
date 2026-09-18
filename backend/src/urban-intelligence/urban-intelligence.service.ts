import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StrategicPoint } from './entities/strategic-point.entity';
import { UrbanEvent, UrbanEventStatus } from './entities/urban-event.entity';
import { CriticalRoute } from './entities/critical-route.entity';
import { CreateStrategicPointDto, UpdateStrategicPointDto } from './dto/strategic-point.dto';
import { CreateUrbanEventDto, UpdateUrbanEventDto } from './dto/urban-event.dto';
import { CreateCriticalRouteDto, UpdateCriticalRouteDto } from './dto/critical-route.dto';
import { CitiesService } from '../cities/cities.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { EventsGateway } from '../events/events.gateway';
import { GeofencesService } from '../geofences/geofences.service';
import { GeofenceCategoriaUrbana, GeofenceStatus } from '../geofences/entities/geofence.entity';
import { HeatmapService, HeatmapRequester } from '../heatmap/heatmap.service';
import { MapsService } from '../tracking/maps.service';
import { AiService } from '../ai/ai.service';
import { WeatherService } from './weather.service';
import { ADMIN_ROLES } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';

type CurrentUser = { role: string; tenantId?: string | null };

// Certificação de produção — nenhuma listagem do módulo devolve a tabela
// inteira sem teto (mesmo padrão já aplicado em Corridas/Motoristas/
// Veículos/agendadas/ocorrências).
const MAX_LIST = 500;

// getMobilidade() faz 1 chamada real à Google Directions API POR rota crítica
// ativa — sem cache, um dashboard em auto-refresh multiplicaria custo/latência
// a cada poucos segundos. Mesmo TTL (25min) e mesma técnica (Map em memória
// por processo) já usados em WeatherService — reaproveita o padrão oficial do
// próprio módulo em vez de inventar um novo.
const MOBILIDADE_CACHE_TTL_MS = 5 * 60 * 1000;

@Injectable()
export class UrbanIntelligenceService {
  private readonly logger = new Logger(UrbanIntelligenceService.name);
  private readonly mobilidadeCache = new Map<string, { data: any; expiresAt: number }>();

  constructor(
    @InjectRepository(StrategicPoint) private readonly pointsRepo: Repository<StrategicPoint>,
    @InjectRepository(UrbanEvent) private readonly eventsRepo: Repository<UrbanEvent>,
    @InjectRepository(CriticalRoute) private readonly routesRepo: Repository<CriticalRoute>,
    private readonly citiesService: CitiesService,
    private readonly auditLogsService: AuditLogsService,
    private readonly eventsGateway: EventsGateway,
    private readonly geofencesService: GeofencesService,
    private readonly heatmapService: HeatmapService,
    private readonly mapsService: MapsService,
    private readonly aiService: AiService,
    private readonly weatherService: WeatherService,
  ) {}

  // ───────────────────────── helpers compartilhados ─────────────────────────

  private assertCanWrite(tenantId: string | null, user: CurrentUser): void {
    if (ADMIN_ROLES.includes(user.role as any)) return;
    if (!tenantId || tenantId !== user.tenantId) {
      throw new ForbiddenException('Você não tem permissão para alterar este registro.');
    }
  }

  private assertCanRead(tenantId: string | null, user: CurrentUser): void {
    if (ADMIN_ROLES.includes(user.role as any)) return;
    if (tenantId && tenantId !== user.tenantId) {
      throw new ForbiddenException('Você não tem permissão para ver este registro.');
    }
  }

  private scopedTenantId(user: CurrentUser, tenantIdParam?: string): string | undefined {
    // TD-M03: fail-CLOSED — franquia sem tenant vinculado → 403.
    return resolveTenantScope(user as any, tenantIdParam, { adminRoles: ADMIN_ROLES });
  }

  private notifyUrbanChange(resource: string, id: string, tenantId: string | null) {
    const payload = { resource, id };
    if (tenantId) this.eventsGateway.broadcastToTenant(tenantId, 'urban.updated', payload);
    else this.eventsGateway.broadcastGlobal('urban.updated', payload);
  }

  // Dependência cruzada com risco identificado (GeofencesService.list): a
  // listagem devolve zonas/áreas em QUALQUER status (Ativa OU Inativa) — é o
  // comportamento certo pra tela de gestão (Painel Master precisa ver/reativar
  // uma cerca desativada), mas errado pra cá: uma Zona Urbana/Área Operacional
  // desativada aparecia com nível de demanda na "Central da Cidade" do app e
  // contava em zonasCadastradas/areasOperacionaisCadastradas do Dashboard como
  // se estivesse operacional. Filtro aplicado no CONSUMIDOR (aqui), não em
  // GeofencesService — a tela de gestão do Painel Master continua vendo tudo.
  private async listZonasAtivas(user: CurrentUser, tenantIdParam: string | undefined, categoria: GeofenceCategoriaUrbana): Promise<any[]> {
    const rows = await this.geofencesService.list(user, tenantIdParam, categoria);
    return rows.filter((z: any) => z.status === GeofenceStatus.ATIVA);
  }

  // Integridade referencial — cidadeId nunca apontava pra um registro real
  // (nenhuma FK no banco, nenhuma checagem no service): um id forjado/
  // digitado errado criava um Ponto Estratégico/Evento/Rota Crítica órfão,
  // silenciosamente exibido como "—" em toda tela que depende de
  // enrichCidade(). CitiesService.findOne() já lança NotFoundException (404)
  // no padrão do resto da plataforma — só propaga.
  private async assertCidadeExiste(cidadeId: string): Promise<void> {
    await this.citiesService.findOne(cidadeId);
  }

  // Regra de negócio ausente: nada impedia dataFim < dataInicio (evento
  // "termina antes de começar"), o que corrompe silenciosamente o filtro
  // `ativo` (listUrbanEvents) e a correlação de Insights Urbanos.
  private assertJanelaValida(dataInicio: Date, dataFim: Date): void {
    if (dataFim.getTime() < dataInicio.getTime()) {
      throw new BadRequestException('A data de término do evento não pode ser anterior à data de início.');
    }
  }

  // Resiliência (certificação de produção): getDashboard()/getInsights()
  // compunham várias fontes independentes (corridas, geofences, IA, clima) num
  // único Promise.all — se QUALQUER uma falhasse (ex.: AiService fora do ar),
  // o dashboard INTEIRO 500ava, inclusive widgets que não têm nada a ver com a
  // fonte que falhou. Cada fonte agora degrada pro próprio fallback seguro e
  // fica registrada no log — o operador vê o que deu pra carregar em vez de
  // uma tela de erro genérica.
  private async settle<T>(promise: Promise<T>, fallback: T, label: string): Promise<T> {
    try {
      return await promise;
    } catch (err) {
      this.logger.warn(`Central de Inteligência Urbana: falha ao carregar "${label}" — usando fallback. ${(err as Error).message}`);
      return fallback;
    }
  }

  // pg/TypeORM devolvem coluna `decimal` como string — normalizado aqui pra
  // nunca vazar string pros consumidores (mesmo cuidado de GeofencesService.enrich()).
  private async enrichCidade<T extends { cidadeId: string; lat?: unknown; lng?: unknown }>(rows: T[]): Promise<(T & { cidadeNome: string })[]> {
    const cidades = await this.citiesService.findByIds(rows.map((r) => r.cidadeId));
    const nomes = new Map(cidades.map((c) => [c.id, `${c.name}/${c.state}`]));
    return rows.map((r) => ({
      ...r,
      cidadeNome: nomes.get(r.cidadeId) ?? '—',
      ...(r.lat != null ? { lat: Number(r.lat) } : {}),
      ...(r.lng != null ? { lng: Number(r.lng) } : {}),
    }));
  }

  // ───────────────────────── Pontos Estratégicos ─────────────────────────

  async listStrategicPoints(user: CurrentUser, tenantIdParam?: string): Promise<any[]> {
    const scopedTenantId = this.scopedTenantId(user, tenantIdParam);
    const q = this.pointsRepo.createQueryBuilder('p').where('p.ativo = true').orderBy('p.nome', 'ASC').take(MAX_LIST);
    if (scopedTenantId) q.andWhere('p.tenant_id IS NULL OR p.tenant_id = :tenantId', { tenantId: scopedTenantId });
    const rows = await q.getMany();
    return this.enrichCidade(rows);
  }

  async getStrategicPoint(id: string, user: CurrentUser): Promise<any> {
    const p = await this.pointsRepo.findOne({ where: { id } });
    if (!p) throw new NotFoundException('Ponto estratégico não encontrado');
    this.assertCanRead(p.tenantId, user);
    const [enriched] = await this.enrichCidade([p]);
    return enriched;
  }

  async createStrategicPoint(dto: CreateStrategicPointDto, user: CurrentUser, userId?: string): Promise<any> {
    await this.assertCidadeExiste(dto.cidadeId);
    const tenantId = user.tenantId ?? null;
    const novo = await this.pointsRepo.save(this.pointsRepo.create({ ...dto, tenantId, ativo: dto.ativo ?? true }));
    await this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action: 'STRATEGIC_POINT_CRIACAO', resource: 'strategic_point', resourceId: novo.id });
    this.notifyUrbanChange('strategic_point', novo.id, tenantId);
    const [enriched] = await this.enrichCidade([novo]);
    return enriched;
  }

  async updateStrategicPoint(id: string, dto: UpdateStrategicPointDto, user: CurrentUser, userId?: string): Promise<any> {
    const p = await this.pointsRepo.findOne({ where: { id } });
    if (!p) throw new NotFoundException('Ponto estratégico não encontrado');
    this.assertCanWrite(p.tenantId, user);
    if (dto.cidadeId) await this.assertCidadeExiste(dto.cidadeId);
    await this.pointsRepo.update(id, dto);
    await this.auditLogsService.log({ tenantId: p.tenantId ?? undefined, userId, action: 'STRATEGIC_POINT_EDICAO', resource: 'strategic_point', resourceId: id });
    this.notifyUrbanChange('strategic_point', id, p.tenantId);
    return this.getStrategicPoint(id, user);
  }

  async removeStrategicPoint(id: string, user: CurrentUser, userId?: string): Promise<void> {
    const p = await this.pointsRepo.findOne({ where: { id } });
    if (!p) throw new NotFoundException('Ponto estratégico não encontrado');
    this.assertCanWrite(p.tenantId, user);
    await this.pointsRepo.delete(id);
    await this.auditLogsService.log({ tenantId: p.tenantId ?? undefined, userId, action: 'STRATEGIC_POINT_EXCLUSAO', resource: 'strategic_point', resourceId: id });
    this.notifyUrbanChange('strategic_point', id, p.tenantId);
  }

  // ───────────────────────── Eventos Urbanos ─────────────────────────

  async listUrbanEvents(user: CurrentUser, tenantIdParam?: string, ativo?: boolean): Promise<any[]> {
    const scopedTenantId = this.scopedTenantId(user, tenantIdParam);
    const q = this.eventsRepo.createQueryBuilder('e').orderBy('e.data_inicio', 'ASC').take(MAX_LIST);
    if (scopedTenantId) q.andWhere('e.tenant_id IS NULL OR e.tenant_id = :tenantId', { tenantId: scopedTenantId });
    if (ativo) q.andWhere("e.status IN ('PLANEJADO','EM_ANDAMENTO')").andWhere('e.data_fim >= :agora', { agora: new Date() });
    const rows = await q.getMany();
    return this.enrichCidade(rows);
  }

  async getUrbanEvent(id: string, user: CurrentUser): Promise<any> {
    const e = await this.eventsRepo.findOne({ where: { id } });
    if (!e) throw new NotFoundException('Evento urbano não encontrado');
    this.assertCanRead(e.tenantId, user);
    const [enriched] = await this.enrichCidade([e]);
    return enriched;
  }

  async createUrbanEvent(dto: CreateUrbanEventDto, user: CurrentUser, userId?: string): Promise<any> {
    await this.assertCidadeExiste(dto.cidadeId);
    const dataInicio = new Date(dto.dataInicio);
    const dataFim = new Date(dto.dataFim);
    this.assertJanelaValida(dataInicio, dataFim);
    const tenantId = user.tenantId ?? null;
    const novo = await this.eventsRepo.save(this.eventsRepo.create({
      ...dto,
      dataInicio,
      dataFim,
      tenantId,
      status: dto.status ?? UrbanEventStatus.PLANEJADO,
    }));
    await this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action: 'URBAN_EVENT_CRIACAO', resource: 'urban_event', resourceId: novo.id });
    this.notifyUrbanChange('urban_event', novo.id, tenantId);
    const [enriched] = await this.enrichCidade([novo]);
    return enriched;
  }

  async updateUrbanEvent(id: string, dto: UpdateUrbanEventDto, user: CurrentUser, userId?: string): Promise<any> {
    const e = await this.eventsRepo.findOne({ where: { id } });
    if (!e) throw new NotFoundException('Evento urbano não encontrado');
    this.assertCanWrite(e.tenantId, user);
    if (dto.cidadeId) await this.assertCidadeExiste(dto.cidadeId);
    const { dataInicio, dataFim, ...resto } = dto;
    const novaDataInicio = dataInicio ? new Date(dataInicio) : e.dataInicio;
    const novaDataFim = dataFim ? new Date(dataFim) : e.dataFim;
    if (dataInicio || dataFim) this.assertJanelaValida(novaDataInicio, novaDataFim);
    await this.eventsRepo.update(id, {
      ...resto,
      ...(dataInicio ? { dataInicio: novaDataInicio } : {}),
      ...(dataFim ? { dataFim: novaDataFim } : {}),
    });
    await this.auditLogsService.log({ tenantId: e.tenantId ?? undefined, userId, action: 'URBAN_EVENT_EDICAO', resource: 'urban_event', resourceId: id });
    this.notifyUrbanChange('urban_event', id, e.tenantId);
    return this.getUrbanEvent(id, user);
  }

  async removeUrbanEvent(id: string, user: CurrentUser, userId?: string): Promise<void> {
    const e = await this.eventsRepo.findOne({ where: { id } });
    if (!e) throw new NotFoundException('Evento urbano não encontrado');
    this.assertCanWrite(e.tenantId, user);
    await this.eventsRepo.delete(id);
    await this.auditLogsService.log({ tenantId: e.tenantId ?? undefined, userId, action: 'URBAN_EVENT_EXCLUSAO', resource: 'urban_event', resourceId: id });
    this.notifyUrbanChange('urban_event', id, e.tenantId);
  }

  // ───────────────────────── Rotas Críticas ─────────────────────────

  async listCriticalRoutes(user: CurrentUser, tenantIdParam?: string, cidadeId?: string): Promise<any[]> {
    const scopedTenantId = this.scopedTenantId(user, tenantIdParam);
    const q = this.routesRepo.createQueryBuilder('r').where('r.ativa = true').orderBy('r.nome', 'ASC').take(MAX_LIST);
    if (scopedTenantId) q.andWhere('r.tenant_id IS NULL OR r.tenant_id = :tenantId', { tenantId: scopedTenantId });
    if (cidadeId) q.andWhere('r.cidade_id = :cidadeId', { cidadeId });
    const rows = await q.getMany();
    return rows.map((r) => ({
      ...r,
      origemLat: Number(r.origemLat), origemLng: Number(r.origemLng),
      destinoLat: Number(r.destinoLat), destinoLng: Number(r.destinoLng),
    }));
  }

  async createCriticalRoute(dto: CreateCriticalRouteDto, user: CurrentUser, userId?: string): Promise<CriticalRoute> {
    await this.assertCidadeExiste(dto.cidadeId);
    const tenantId = user.tenantId ?? null;
    const novo = await this.routesRepo.save(this.routesRepo.create({ ...dto, tenantId, ativa: dto.ativa ?? true }));
    await this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action: 'CRITICAL_ROUTE_CRIACAO', resource: 'critical_route', resourceId: novo.id });
    return novo;
  }

  async updateCriticalRoute(id: string, dto: UpdateCriticalRouteDto, user: CurrentUser, userId?: string): Promise<CriticalRoute> {
    const r = await this.routesRepo.findOne({ where: { id } });
    if (!r) throw new NotFoundException('Rota crítica não encontrada');
    this.assertCanWrite(r.tenantId, user);
    if (dto.cidadeId) await this.assertCidadeExiste(dto.cidadeId);
    await this.routesRepo.update(id, dto);
    await this.auditLogsService.log({ tenantId: r.tenantId ?? undefined, userId, action: 'CRITICAL_ROUTE_EDICAO', resource: 'critical_route', resourceId: id });
    return this.routesRepo.findOne({ where: { id } }) as Promise<CriticalRoute>;
  }

  async removeCriticalRoute(id: string, user: CurrentUser, userId?: string): Promise<void> {
    const r = await this.routesRepo.findOne({ where: { id } });
    if (!r) throw new NotFoundException('Rota crítica não encontrada');
    this.assertCanWrite(r.tenantId, user);
    await this.routesRepo.delete(id);
    await this.auditLogsService.log({ tenantId: r.tenantId ?? undefined, userId, action: 'CRITICAL_ROUTE_EXCLUSAO', resource: 'critical_route', resourceId: id });
  }

  // ───────────────────────── Endpoints compostos ─────────────────────────

  async getWeather(cidadeId: string) {
    return this.weatherService.getForCity(cidadeId);
  }

  // ───────────────────────── Regiões da Cidade (Zonas + movimento real) ─────

  private toRad(deg: number): number {
    return (deg * Math.PI) / 180;
  }

  private pointInCircle(lat: number, lng: number, center: { lat: number; lng: number }, radiusMeters: number): boolean {
    const R = 6371000;
    const dLat = this.toRad(lat - center.lat);
    const dLng = this.toRad(lng - center.lng);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(this.toRad(center.lat)) * Math.cos(this.toRad(lat)) * Math.sin(dLng / 2) ** 2;
    const dist = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return dist <= radiusMeters;
  }

  // Ray casting padrão — poligono é a mesma lista {lat,lng} desenhada no
  // CercaMapEditor (Painel Master), sem depender de nenhuma lib de geometria.
  private pointInPolygon(lat: number, lng: number, poligono: { lat: number; lng: number }[]): boolean {
    let inside = false;
    for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
      const yi = poligono[i].lat, xi = poligono[i].lng;
      const yj = poligono[j].lat, xj = poligono[j].lng;
      const intersect = (yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  // "Regiões da Cidade" (app passageiro) — nunca fabrica número de
  // movimento/demanda: conta quantos pontos da MESMA amostra real do Mapa de
  // Calor (GET /corridas/heatmap) caem dentro do polígono/círculo de cada
  // zona urbana. nivelDemanda é relativo ao máximo entre as zonas desta
  // consulta (não um limiar absoluto inventado).
  async getZonasComMovimento(user: CurrentUser, tenantIdParam?: string) {
    // Gate Final — consome o MESMO HeatmapService Enterprise do Painel Master
    // (mesmo snapshot, mesmo cache, mesmo RBAC, mesma observabilidade). O
    // escopo de tenant é resolvido server-side pelo HeatmapService.
    const [zonas, heatmap] = await Promise.all([
      this.listZonasAtivas(user, tenantIdParam, GeofenceCategoriaUrbana.ZONA_URBANA),
      this.heatmapService.getHeatmap({ user: user as unknown as HeatmapRequester, tenantIdParam }),
    ]);
    const pontos: { lat: number; lng: number }[] = (heatmap as { points?: { lat: number; lng: number }[] }).points ?? [];

    const contagens = zonas.map((z: any) => {
      let corridasRecentes = 0;
      for (const p of pontos) {
        const dentro = z.tipoDesenho === 'CIRCULO' && z.circuloCentro
          ? this.pointInCircle(p.lat, p.lng, z.circuloCentro, z.circuloRaioMetros)
          : Array.isArray(z.poligono) && z.poligono.length > 0
            ? this.pointInPolygon(p.lat, p.lng, z.poligono)
            : false;
        if (dentro) corridasRecentes++;
      }
      return { id: z.id, nome: z.nome, cidadeNome: z.cidadeNome, cor: z.cor, corridasRecentes };
    });

    const max = Math.max(1, ...contagens.map((c) => c.corridasRecentes));
    return contagens.map((c) => ({
      ...c,
      nivelDemanda: c.corridasRecentes === 0 ? 'baixa' : c.corridasRecentes / max >= 0.6 ? 'alta' : c.corridasRecentes / max >= 0.25 ? 'media' : 'baixa',
    }));
  }

  // Avalia cada rota crítica ativa da cidade contra o trânsito real (Directions
  // API com departure_time=now) e classifica o nível de congestionamento pela
  // razão entre duração-com-trânsito e duração normal.
  //
  // Certificação de produção — achado real: esta chamada faz 1 requisição PAGA
  // à Google Directions API POR rota crítica ativa, sem cache nenhum. Um
  // dashboard em auto-refresh (ou só 2-3 operadores olhando a mesma tela)
  // multiplicava custo e latência a cada poucos segundos, sem limite algum —
  // e o custo cresce linearmente com quantas rotas críticas a franquia já
  // cadastrou (sem teto). Cache curto por (cidade, tenant) — mesma técnica já
  // usada em WeatherService.getForCity() neste mesmo módulo — resolve o vetor
  // de maior impacto (polling) sem fingir precisão que trânsito ao vivo não
  // tem de qualquer forma num TTL de minutos.
  async getMobilidade(cidadeId: string, user: CurrentUser, tenantIdParam?: string) {
    const scopedTenantId = this.scopedTenantId(user, tenantIdParam);
    const cacheKey = `${cidadeId}:${scopedTenantId ?? '__rede__'}`;
    const cached = this.mobilidadeCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.data;

    const rotas = await this.listCriticalRoutes(user, tenantIdParam, cidadeId);
    const avaliacoes = await Promise.all(rotas.map(async (r) => {
      const rota = await this.mapsService.getRoute(Number(r.origemLat), Number(r.origemLng), Number(r.destinoLat), Number(r.destinoLng), { withTraffic: true });
      const comTrafego = rota.durationInTrafficMinutes ?? rota.durationMinutes;
      const razao = rota.durationMinutes > 0 ? comTrafego / rota.durationMinutes : 1;
      const nivel = razao >= 1.5 ? 'INTENSO' : razao >= 1.15 ? 'MODERADO' : 'LEVE';
      return {
        id: r.id,
        nome: r.nome,
        origemEndereco: r.origemEndereco,
        destinoEndereco: r.destinoEndereco,
        distanciaKm: rota.distanceKm,
        duracaoNormalMinutos: rota.durationMinutes,
        duracaoComTransitoMinutos: comTrafego,
        nivelCongestionamento: nivel,
      };
    }));
    this.mobilidadeCache.set(cacheKey, { data: avaliacoes, expiresAt: Date.now() + MOBILIDADE_CACHE_TTL_MS });
    return avaliacoes;
  }

  async getInsights(user: CurrentUser, tenantIdParam?: string) {
    const scopedTenantId = this.scopedTenantId(user, tenantIdParam);
    // Base de IA é a razão de existir do endpoint — deixado propagar (500) se
    // falhar, não há "insight" nenhum sem ela. A correlação urbana abaixo é
    // secundária e não pode derrubar a base por causa dela.
    const base = await this.aiService.getInsights(scopedTenantId);

    const [eventosAtivos, areasOperacionais] = await Promise.all([
      this.settle(this.listUrbanEvents(user, tenantIdParam, true), [] as any[], 'eventos urbanos ativos (insights)'),
      this.settle(this.listZonasAtivas(user, tenantIdParam, GeofenceCategoriaUrbana.AREA_OPERACIONAL), [] as any[], 'áreas operacionais (insights)'),
    ]);

    const correlacoes: string[] = [];
    for (const evento of eventosAtivos) {
      if (evento.impactoEsperado === 'ALTO' || evento.impactoEsperado === 'MUITO_ALTO') {
        correlacoes.push(`Evento "${evento.nome}" (${evento.cidadeNome}) com impacto ${evento.impactoEsperado.toLowerCase()} — considere reforço de motoristas na região.`);
      }
    }
    if (areasOperacionais.length === 0) {
      correlacoes.push('Nenhuma área operacional configurada ainda — cadastre zonas Premium/Alta Demanda para priorizar distribuição.');
    }

    return {
      ...base,
      urbano: {
        eventosAtivos: eventosAtivos.length,
        areasOperacionaisAtivas: areasOperacionais.length,
        correlacoes,
      },
    };
  }

  async getDashboard(user: CurrentUser, tenantIdParam?: string) {
    const scopedTenantId = this.scopedTenantId(user, tenantIdParam);

    const [heatmap, eventosAtivos, pontos, areasOperacionais, zonasUrbanas, insightsBase] = await Promise.all([
      this.settle(this.heatmapService.getHeatmap({ user: user as unknown as HeatmapRequester, tenantIdParam }), { points: [], franquias: [], diaMaisMovimentado: null } as any, 'heatmap de corridas'),
      this.settle(this.listUrbanEvents(user, tenantIdParam, true), [] as any[], 'eventos urbanos ativos'),
      this.settle(this.listStrategicPoints(user, tenantIdParam), [] as any[], 'pontos estratégicos'),
      this.settle(this.listZonasAtivas(user, tenantIdParam, GeofenceCategoriaUrbana.AREA_OPERACIONAL), [] as any[], 'áreas operacionais'),
      this.settle(this.listZonasAtivas(user, tenantIdParam, GeofenceCategoriaUrbana.ZONA_URBANA), [] as any[], 'zonas urbanas'),
      this.settle(
        this.aiService.getInsights(scopedTenantId) as Promise<{ corridas: { total: number; taxaCancelamento: number } }>,
        { corridas: { total: 0, taxaCancelamento: 0 } } as any,
        'insights de IA',
      ),
    ]);

    // Clima só é resolvido para uma cidade com franquias ativas nesta consulta
    // (evita geocodificar/chamar a API de clima pra toda cidade cadastrada sem
    // nenhuma operação real). Usa a cidade da 1ª área operacional/zona/ponto
    // cadastrado como referência quando existe; senão fica null (sem dado fake).
    const cidadeReferenciaId = areasOperacionais[0]?.cidadeId ?? zonasUrbanas[0]?.cidadeId ?? pontos[0]?.cidadeId ?? null;
    const clima = cidadeReferenciaId ? await this.settle(this.weatherService.getForCity(cidadeReferenciaId), null, 'clima operacional') : null;

    return {
      fluxoAtual: {
        // Aproximação (não há status "em andamento" na agregação do heatmap):
        // total do período menos o que já terminou (finalizada ou cancelada).
        corridasEmAndamento: (heatmap.franquias ?? []).reduce((acc: number, f: any) => acc + (f.corridas ?? 0) - (f.finalizadas ?? 0) - (f.canceladas ?? 0), 0),
        diaMaisMovimentado: heatmap.diaMaisMovimentado ?? null,
      },
      areasMovimentadas: (heatmap.franquias ?? []).slice(0, 5),
      eventosAtivos: eventosAtivos.length,
      zonasCadastradas: zonasUrbanas.length,
      areasOperacionaisCadastradas: areasOperacionais.length,
      pontosEstrategicos: pontos.length,
      demanda: {
        totalCorridas: insightsBase.corridas?.total ?? 0,
        taxaCancelamento: insightsBase.corridas?.taxaCancelamento ?? 0,
      },
      corridasAmostraHeatmap: (heatmap.points ?? []).length,
      climaOperacional: clima,
      generatedAt: new Date().toISOString(),
    };
  }
}
