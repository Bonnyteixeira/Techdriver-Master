import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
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
import { GeofenceCategoriaUrbana } from '../geofences/entities/geofence.entity';
import { CorridasService } from '../corridas/corridas.service';
import { MapsService } from '../tracking/maps.service';
import { AiService } from '../ai/ai.service';
import { WeatherService } from './weather.service';
import { ADMIN_ROLES } from '../roles/roles.enum';

type CurrentUser = { role: string; tenantId?: string | null };

@Injectable()
export class UrbanIntelligenceService {
  constructor(
    @InjectRepository(StrategicPoint) private readonly pointsRepo: Repository<StrategicPoint>,
    @InjectRepository(UrbanEvent) private readonly eventsRepo: Repository<UrbanEvent>,
    @InjectRepository(CriticalRoute) private readonly routesRepo: Repository<CriticalRoute>,
    private readonly citiesService: CitiesService,
    private readonly auditLogsService: AuditLogsService,
    private readonly eventsGateway: EventsGateway,
    private readonly geofencesService: GeofencesService,
    private readonly corridasService: CorridasService,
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
    return ADMIN_ROLES.includes(user.role as any) ? tenantIdParam : (user.tenantId ?? undefined);
  }

  private notifyUrbanChange(resource: string, id: string, tenantId: string | null) {
    const payload = { resource, id };
    if (tenantId) this.eventsGateway.broadcastToTenant(tenantId, 'urban.updated', payload);
    else this.eventsGateway.broadcastGlobal('urban.updated', payload);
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
    const q = this.pointsRepo.createQueryBuilder('p').where('p.ativo = true').orderBy('p.nome', 'ASC');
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
    const q = this.eventsRepo.createQueryBuilder('e').orderBy('e.data_inicio', 'ASC');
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
    const tenantId = user.tenantId ?? null;
    const novo = await this.eventsRepo.save(this.eventsRepo.create({
      ...dto,
      dataInicio: new Date(dto.dataInicio),
      dataFim: new Date(dto.dataFim),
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
    const { dataInicio, dataFim, ...resto } = dto;
    await this.eventsRepo.update(id, {
      ...resto,
      ...(dataInicio ? { dataInicio: new Date(dataInicio) } : {}),
      ...(dataFim ? { dataFim: new Date(dataFim) } : {}),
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
    const q = this.routesRepo.createQueryBuilder('r').where('r.ativa = true').orderBy('r.nome', 'ASC');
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
    const tenantId = user.tenantId ?? null;
    const novo = await this.routesRepo.save(this.routesRepo.create({ ...dto, tenantId, ativa: dto.ativa ?? true }));
    await this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action: 'CRITICAL_ROUTE_CRIACAO', resource: 'critical_route', resourceId: novo.id });
    return novo;
  }

  async updateCriticalRoute(id: string, dto: UpdateCriticalRouteDto, user: CurrentUser, userId?: string): Promise<CriticalRoute> {
    const r = await this.routesRepo.findOne({ where: { id } });
    if (!r) throw new NotFoundException('Rota crítica não encontrada');
    this.assertCanWrite(r.tenantId, user);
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
    const scopedTenantId = this.scopedTenantId(user, tenantIdParam);
    const [zonas, heatmap] = await Promise.all([
      this.geofencesService.list(user, tenantIdParam, GeofenceCategoriaUrbana.ZONA_URBANA),
      this.corridasService.getHeatmapData({ tenantId: scopedTenantId }),
    ]);
    const pontos: { lat: number; lng: number }[] = heatmap.points ?? [];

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
  async getMobilidade(cidadeId: string, user: CurrentUser, tenantIdParam?: string) {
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
    return avaliacoes;
  }

  async getInsights(user: CurrentUser, tenantIdParam?: string) {
    const scopedTenantId = this.scopedTenantId(user, tenantIdParam);
    const base = await this.aiService.getInsights(scopedTenantId);

    const [eventosAtivos, areasOperacionais] = await Promise.all([
      this.listUrbanEvents(user, tenantIdParam, true),
      this.geofencesService.list(user, tenantIdParam, GeofenceCategoriaUrbana.AREA_OPERACIONAL),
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
      this.corridasService.getHeatmapData({ tenantId: scopedTenantId }),
      this.listUrbanEvents(user, tenantIdParam, true),
      this.listStrategicPoints(user, tenantIdParam),
      this.geofencesService.list(user, tenantIdParam, GeofenceCategoriaUrbana.AREA_OPERACIONAL),
      this.geofencesService.list(user, tenantIdParam, GeofenceCategoriaUrbana.ZONA_URBANA),
      this.aiService.getInsights(scopedTenantId) as Promise<{ corridas: { total: number; taxaCancelamento: number } }>,
    ]);

    // Clima só é resolvido para uma cidade com franquias ativas nesta consulta
    // (evita geocodificar/chamar a API de clima pra toda cidade cadastrada sem
    // nenhuma operação real). Usa a cidade da 1ª área operacional/zona/ponto
    // cadastrado como referência quando existe; senão fica null (sem dado fake).
    const cidadeReferenciaId = areasOperacionais[0]?.cidadeId ?? zonasUrbanas[0]?.cidadeId ?? pontos[0]?.cidadeId ?? null;
    const clima = cidadeReferenciaId ? await this.weatherService.getForCity(cidadeReferenciaId) : null;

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
