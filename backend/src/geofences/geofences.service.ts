import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import {
  Geofence, GeofenceStatus, GeofenceCategoriaUrbana, GeofenceTipoCobertura, GeofenceTipoDesenho,
} from './entities/geofence.entity';
import { CreateGeofenceDto, UpdateGeofenceDto } from './dto/geofence.dto';
import { CitiesService } from '../cities/cities.service';
import { AuditLog } from '../audit-logs/entities/audit-log.entity';
import { AuditLogsSealerService } from '../audit-logs/audit-logs-sealer.service';
import { EventsGateway } from '../events/events.gateway';
import { MetricsService } from '../observability/metrics.service';
import { GeofenceRulesService } from './geofence-rules.service';
import { ADMIN_ROLES } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';
import { validarPoligono, coordenadaValida, areaKm2 } from '../common/geo/geo.util';

type CurrentUser = { role: string; tenantId?: string | null };
type Ator = CurrentUser & { sub?: string; ip?: string };

// Campos que o operador pode editar (whitelist explícita — nunca um spread do
// DTO: id/tenantId/createdAt/updatedAt são internos e nunca entram por aqui).
const CAMPOS_EDITAVEIS = [
  'nome', 'descricao', 'status', 'cidadeId', 'tipoCobertura', 'tipoDesenho',
  'poligono', 'circuloCentro', 'circuloRaioMetros', 'centro', 'areaKm2',
  'categoriasTodas', 'categoriasIds', 'regras', 'cor', 'transparencia',
  'categoriaUrbana', 'tipoAreaOperacional', 'multiplicadorTarifa', 'prioridadeDistribuicao',
] as const;
type CampoEditavel = typeof CAMPOS_EDITAVEIS[number];

// Teto da listagem. É uma tela de UI (grid + mini-mapa), não exportação de
// dados: 250 é 5–25× o que a maior franquia real tem. Cada linha carrega o
// polígono inteiro (jsonb) — serializar 500 sob carga concorrente numa bancada
// de 4 vCPU passava de 500 ms; 250 fica confortável.
const LIST_MAX = 250;

function snapshot(g: Geofence) {
  return {
    nome: g.nome, descricao: g.descricao ?? null, status: g.status,
    cidadeId: g.cidadeId, tipoCobertura: g.tipoCobertura, tipoDesenho: g.tipoDesenho,
    poligono: g.poligono ?? [], circuloCentro: g.circuloCentro ?? null,
    circuloRaioMetros: Number(g.circuloRaioMetros ?? 0), areaKm2: Number(g.areaKm2 ?? 0),
    categoriasTodas: g.categoriasTodas, categoriasIds: g.categoriasIds ?? [],
    regras: g.regras, cor: g.cor, transparencia: g.transparencia,
    categoriaUrbana: g.categoriaUrbana ?? null, tipoAreaOperacional: g.tipoAreaOperacional ?? null,
    multiplicadorTarifa: g.multiplicadorTarifa != null ? Number(g.multiplicadorTarifa) : null,
    prioridadeDistribuicao: g.prioridadeDistribuicao ?? null,
    tenantId: g.tenantId ?? null,
  };
}

@Injectable()
export class GeofencesService {
  constructor(
    @InjectRepository(Geofence) private readonly repo: Repository<Geofence>,
    private readonly citiesService: CitiesService,
    private readonly eventsGateway: EventsGateway,
    private readonly metrics: MetricsService,
    private readonly sealer: AuditLogsSealerService,
    private readonly geofenceRules: GeofenceRulesService,
  ) {}

  // Só cercas categorizadas pela Central de Inteligência Urbana notificam em
  // tempo real (Zonas Urbanas/Áreas Operacionais).
  private notifyUrbanChange(g: { id: string; tenantId: string | null; categoriaUrbana?: GeofenceCategoriaUrbana | null }) {
    if (!g.categoriaUrbana) return;
    const payload = { resource: 'geofence', id: g.id, categoriaUrbana: g.categoriaUrbana };
    if (g.tenantId) this.eventsGateway.broadcastToTenant(g.tenantId, 'urban.updated', payload);
    else this.eventsGateway.broadcastGlobal('urban.updated', payload);
  }

  // Auditoria na MESMA transação da mutação (Gate Tarifas Dinâmicas — Achado 2):
  // se a auditoria falha, a mutação reverte. chain_pos/hash são preenchidos pela
  // selagem assíncrona (migr. 1700000145000).
  private async auditar(
    em: EntityManager, action: string,
    ref: { id: string; tenantId: string | null }, ator: Ator,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    const r = em.getRepository(AuditLog);
    await r.save(r.create({
      tenantId: ref.tenantId ?? undefined,
      userId: ator.sub,
      action,
      resource: 'geofence',
      resourceId: ref.id,
      ip: ator.ip,
      metadata,
    }));
    this.metrics.incGeofenceMutation(action);
  }

  private async txn<T>(tenantId: string | null, fn: (em: EntityManager) => Promise<T>): Promise<T> {
    const r = await this.repo.manager.transaction(fn);
    this.sealer.kick();
    this.geofenceRules.invalidar(tenantId);
    return r;
  }

  private assertCanWrite(g: Geofence, user: CurrentUser): void {
    if (ADMIN_ROLES.includes(user.role as any)) return;
    if (!g.tenantId || g.tenantId !== user.tenantId) {
      throw new ForbiddenException('Você não tem permissão para alterar esta cerca geográfica.');
    }
  }

  private assertCanRead(g: Geofence, user: CurrentUser): void {
    if (ADMIN_ROLES.includes(user.role as any)) return;
    if (g.tenantId && g.tenantId !== user.tenantId) {
      throw new ForbiddenException('Você não tem permissão para ver esta cerca geográfica.');
    }
  }

  // Consistência de geometria por tipo de cobertura/desenho. Roda em create e
  // update (quando qualquer campo geométrico é tocado).
  private validarGeometria(campos: Partial<Geofence>): void {
    const cobertura = campos.tipoCobertura;
    const desenho = campos.tipoDesenho;
    if (cobertura === GeofenceTipoCobertura.CIDADE_INTEIRA) return; // sem geometria

    if (desenho === GeofenceTipoDesenho.CIRCULO) {
      if (!coordenadaValida(campos.circuloCentro as any)) {
        throw new BadRequestException('Cerca do tipo círculo exige um centro (circuloCentro) com coordenada válida.');
      }
      const raio = Number(campos.circuloRaioMetros ?? 0);
      if (!(raio > 0)) throw new BadRequestException('Cerca do tipo círculo exige circuloRaioMetros > 0.');
      return;
    }

    // POLIGONO (default)
    const v = validarPoligono(campos.poligono as any);
    if (!v.valido) throw new BadRequestException(v.motivo ?? 'Polígono inválido.');
    if (campos.centro && !coordenadaValida(campos.centro as any)) {
      throw new BadRequestException('Centro (centro) com coordenada inválida.');
    }
  }

  private tocaGeometria(campos: Partial<Geofence>): boolean {
    return ['tipoCobertura', 'tipoDesenho', 'poligono', 'circuloCentro', 'circuloRaioMetros', 'centro']
      .some((k) => (campos as Record<string, unknown>)[k] !== undefined);
  }

  private async enrich(rows: Geofence[]): Promise<any[]> {
    const cidades = await this.citiesService.findByIds(rows.map((r) => r.cidadeId));
    const nomes = new Map(cidades.map((c) => [c.id, `${c.name}/${c.state}`]));
    return rows.map((r) => ({
      ...r,
      cidadeNome: nomes.get(r.cidadeId) ?? '—',
      circuloRaioMetros: Number(r.circuloRaioMetros),
      areaKm2: Number(r.areaKm2),
    }));
  }

  async list(user: CurrentUser, tenantIdParam?: string, categoriaUrbana?: GeofenceCategoriaUrbana): Promise<any[]> {
    // Param pollution / injeção: `?categoriaUrbana=A&categoriaUrbana=B` chega
    // como "A,B" e viraria `categoria_urbana = 'A,B'` → 500 (enum inválido).
    if (categoriaUrbana != null && !Object.values(GeofenceCategoriaUrbana).includes(categoriaUrbana)) {
      throw new BadRequestException('categoriaUrbana inválida.');
    }
    // fail-CLOSED — franquia sem tenant vinculado → 403.
    const scopedTenantId = resolveTenantScope(user as any, tenantIdParam, { adminRoles: ADMIN_ROLES });

    // Escala (Critério 11): `WHERE tenant_id = X OR tenant_id IS NULL` derruba o
    // índice (o planner vira Seq Scan a 100k linhas). São DUAS consultas
    // indexadas (própria + rede) mescladas e cortadas em memória — a de rede é
    // sempre um punhado de linhas.
    const base = () => {
      const q = this.repo.createQueryBuilder('g').orderBy('g.created_at', 'DESC').take(LIST_MAX);
      if (categoriaUrbana) q.andWhere('g.categoria_urbana = :cu', { cu: categoriaUrbana });
      return q;
    };
    let rows: Geofence[];
    if (!scopedTenantId) {
      rows = await base().getMany(); // Matriz sem tenant → rede inteira
    } else {
      const [proprias, rede] = await Promise.all([
        base().andWhere('g.tenant_id = :t', { t: scopedTenantId }).getMany(),
        base().andWhere('g.tenant_id IS NULL').getMany(),
      ]);
      rows = [...proprias, ...rede]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, LIST_MAX);
    }
    return this.enrich(rows);
  }

  async get(id: string, user?: CurrentUser): Promise<any> {
    const g = await this.repo.findOne({ where: { id } });
    if (!g) throw new NotFoundException('Cerca geográfica não encontrada');
    if (user) this.assertCanRead(g, user);
    const [enriched] = await this.enrich([g]);
    return enriched;
  }

  async create(dto: CreateGeofenceDto, user: Ator, tenantIdParam?: string): Promise<any> {
    const { cidadeNome: _cidadeNome, tenantId: _ignore, ...campos } = dto;
    // Governança Matriz × Franqueado: papel Matriz escolhe o tenant alvo via
    // ?tenantId= (ou omite → cerca de rede, tenant_id NULL); papel de franquia é
    // sempre travado no próprio tenant do JWT. Antes o `create` só olhava
    // `user.tenantId` → a Matriz só conseguia criar cerca DE REDE, nunca em nome
    // de uma franquia (divergente de dispatch/dynamic-fares/marketing).
    const tenantId = resolveTenantScope(user as any, tenantIdParam, { adminRoles: ADMIN_ROLES }) ?? null;
    this.validarGeometria(campos as Partial<Geofence>);
    // Transação = SÓ a mutação + o rastro de auditoria (Achado 2). enrich() e o
    // broadcast WS acontecem DEPOIS do commit — nunca segurando uma 2ª conexão
    // enquanto a transação prende a 1ª (sob concorrência isso esgota o pool → 500).
    const novo = await this.txn(tenantId, async (em) => {
      const rr = em.getRepository(Geofence);
      const g = await rr.save(rr.create({
        ...campos, tenantId, status: dto.status ?? GeofenceStatus.ATIVA,
        areaKm2: campos.tipoCobertura === GeofenceTipoCobertura.PERSONALIZADA && campos.tipoDesenho !== GeofenceTipoDesenho.CIRCULO
          ? +areaKm2(campos.poligono as any).toFixed(2) : (campos.areaKm2 ?? 0),
      }));
      await this.auditar(em, 'GEOFENCE_CRIACAO', g, user, { depois: snapshot(g) });
      return g;
    });
    this.notifyUrbanChange(novo);
    return (await this.enrich([novo]))[0];
  }

  async update(id: string, dto: UpdateGeofenceDto, user: Ator): Promise<any> {
    const patch: Partial<Record<CampoEditavel, unknown>> = {};
    for (const campo of CAMPOS_EDITAVEIS) {
      if ((dto as Record<string, unknown>)[campo] !== undefined) patch[campo] = (dto as Record<string, unknown>)[campo];
    }
    const depoisRow = await this.txn(null, async (em) => {
      const rr = em.getRepository(Geofence);
      const antesRow = await rr.findOne({ where: { id } });
      if (!antesRow) throw new NotFoundException('Cerca geográfica não encontrada');
      this.assertCanWrite(antesRow, user);
      const antes = snapshot(antesRow);
      if (this.tocaGeometria(patch as Partial<Geofence>)) {
        this.validarGeometria({ ...antesRow, ...patch } as Partial<Geofence>);
        if (patch.poligono !== undefined && (patch.tipoDesenho ?? antesRow.tipoDesenho) !== GeofenceTipoDesenho.CIRCULO
          && (patch.tipoCobertura ?? antesRow.tipoCobertura) !== GeofenceTipoCobertura.CIDADE_INTEIRA) {
          patch.areaKm2 = +areaKm2(patch.poligono as any).toFixed(2);
        }
      }
      if (Object.keys(patch).length) await rr.update(id, patch as Partial<Geofence>);
      const depois = rr.merge(antesRow, patch as Partial<Geofence>, { updatedAt: new Date() });
      const depoisSnap = snapshot(depois);
      const camposAlterados = Object.keys(patch).filter(
        (k) => JSON.stringify((antes as Record<string, unknown>)[k]) !== JSON.stringify((depoisSnap as Record<string, unknown>)[k]),
      );
      await this.auditar(em, 'GEOFENCE_EDICAO', { id, tenantId: antesRow.tenantId }, user, { antes, depois: depoisSnap, camposAlterados });
      this.geofenceRules.invalidar(antesRow.tenantId);
      return depois;
    });
    this.notifyUrbanChange(depoisRow);
    return (await this.enrich([depoisRow]))[0];
  }

  async duplicate(id: string, user: Ator): Promise<any> {
    const copia = await this.txn(null, async (em) => {
      const rr = em.getRepository(Geofence);
      const original = await rr.findOne({ where: { id } });
      if (!original) throw new NotFoundException('Cerca geográfica não encontrada');
      // IDOR: uma franquia NÃO pode duplicar a cerca de outra franquia (isso
      // exfiltraria a geometria/config alheia para o tenant dela).
      this.assertCanRead(original, user);
      const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = original;
      const tenantId = ADMIN_ROLES.includes(user.role as any) ? original.tenantId : (user.tenantId ?? null);
      const c = await rr.save(rr.create({ ...rest, tenantId, nome: `${original.nome} • Cópia`, status: GeofenceStatus.INATIVA }));
      await this.auditar(em, 'GEOFENCE_DUPLICACAO', c, user, { origemId: original.id, depois: snapshot(c) });
      this.geofenceRules.invalidar(tenantId);
      return c;
    });
    this.notifyUrbanChange(copia);
    return (await this.enrich([copia]))[0];
  }

  async toggleActive(id: string, user: Ator): Promise<any> {
    const depoisRow = await this.txn(null, async (em) => {
      const rr = em.getRepository(Geofence);
      const g = await rr.findOne({ where: { id } });
      if (!g) throw new NotFoundException('Cerca geográfica não encontrada');
      this.assertCanWrite(g, user);
      const de = g.status;
      const status = de === GeofenceStatus.ATIVA ? GeofenceStatus.INATIVA : GeofenceStatus.ATIVA;
      await rr.update(id, { status });
      const action = status === GeofenceStatus.ATIVA ? 'GEOFENCE_ATIVACAO' : 'GEOFENCE_DESATIVACAO';
      await this.auditar(em, action, { id, tenantId: g.tenantId }, user, { de, para: status });
      this.geofenceRules.invalidar(g.tenantId);
      return rr.merge(g, { status, updatedAt: new Date() });
    });
    this.notifyUrbanChange({ id: depoisRow.id, tenantId: depoisRow.tenantId, categoriaUrbana: depoisRow.categoriaUrbana });
    return (await this.enrich([depoisRow]))[0];
  }

  async remove(id: string, user: Ator): Promise<void> {
    return this.txn(null, async (em) => {
      const rr = em.getRepository(Geofence);
      const g = await rr.findOne({ where: { id } });
      if (!g) throw new NotFoundException('Cerca geográfica não encontrada');
      this.assertCanWrite(g, user);
      await rr.delete(id);
      await this.auditar(em, 'GEOFENCE_EXCLUSAO', { id, tenantId: g.tenantId }, user, { antes: snapshot(g) });
      this.geofenceRules.invalidar(g.tenantId);
      this.notifyUrbanChange(g);
    });
  }
}
