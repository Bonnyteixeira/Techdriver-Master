import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Geofence, GeofenceStatus, GeofenceCategoriaUrbana } from './entities/geofence.entity';
import { CreateGeofenceDto, UpdateGeofenceDto } from './dto/geofence.dto';
import { CitiesService } from '../cities/cities.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { EventsGateway } from '../events/events.gateway';
import { ADMIN_ROLES } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';

type CurrentUser = { role: string; tenantId?: string | null };

@Injectable()
export class GeofencesService {
  constructor(
    @InjectRepository(Geofence) private readonly repo: Repository<Geofence>,
    private readonly citiesService: CitiesService,
    private readonly auditLogsService: AuditLogsService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  // Só cercas categorizadas pela Central de Inteligência Urbana notificam em tempo
  // real (Zonas Urbanas/Áreas Operacionais) — cerca de despacho tradicional
  // (categoriaUrbana null) nunca emitiu nada antes disso e continua não emitindo.
  private notifyUrbanChange(g: Geofence) {
    if (!g.categoriaUrbana) return;
    const payload = { resource: 'geofence', id: g.id, categoriaUrbana: g.categoriaUrbana };
    if (g.tenantId) this.eventsGateway.broadcastToTenant(g.tenantId, 'urban.updated', payload);
    else this.eventsGateway.broadcastGlobal('urban.updated', payload);
  }

  private audit(tenantId: string | null, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action, resource: 'geofence', resourceId });
  }

  // Cerca de rede (tenant_id NULL, criada pela Matriz) só pode ser editada/excluída
  // pela própria Matriz; uma franquia só edita as próprias cercas, nunca as de outra
  // franquia nem as de rede — apenas visualiza (list já devolve as duas juntas).
  private assertCanWrite(g: Geofence, user: CurrentUser): void {
    if (ADMIN_ROLES.includes(user.role as any)) return;
    if (!g.tenantId || g.tenantId !== user.tenantId) {
      throw new ForbiddenException('Você não tem permissão para alterar esta cerca geográfica.');
    }
  }

  // Leitura é mais permissiva que escrita (mesma regra de list()): cerca de rede
  // (tenant_id NULL) é visível a todos, cerca de franquia só à própria franquia.
  private assertCanRead(g: Geofence, user: CurrentUser): void {
    if (ADMIN_ROLES.includes(user.role as any)) return;
    if (g.tenantId && g.tenantId !== user.tenantId) {
      throw new ForbiddenException('Você não tem permissão para ver esta cerca geográfica.');
    }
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

  // tenantId ausente + Matriz = sem filtro, vê tudo; caso contrário (franquia, ou
  // Matriz filtrando por uma franquia específica) = só as próprias cercas + as de
  // rede (tenant_id NULL). Franquia nunca enxerga cercas de outra franquia mesmo
  // manipulando o query param — tenantId é sempre travado no próprio token.
  async list(user: CurrentUser, tenantIdParam?: string, categoriaUrbana?: GeofenceCategoriaUrbana): Promise<any[]> {
    // TD-M03: fail-CLOSED — franquia sem tenant vinculado → 403.
    const scopedTenantId = resolveTenantScope(user as any, tenantIdParam, { adminRoles: ADMIN_ROLES });
    const q = this.repo.createQueryBuilder('g').orderBy('g.created_at', 'DESC');
    if (scopedTenantId) q.where('g.tenant_id IS NULL OR g.tenant_id = :tenantId', { tenantId: scopedTenantId });
    if (categoriaUrbana) q.andWhere('g.categoria_urbana = :categoriaUrbana', { categoriaUrbana });
    const rows = await q.getMany();
    return this.enrich(rows);
  }

  // user opcional: chamado internamente por update/toggleActive/remove (que já
  // validaram acesso de escrita ao registro antes de chamar) sem precisar
  // revalidar — só a rota pública GET /geofences/:id passa o user aqui.
  async get(id: string, user?: CurrentUser): Promise<any> {
    const g = await this.repo.findOne({ where: { id } });
    if (!g) throw new NotFoundException('Cerca geográfica não encontrada');
    if (user) this.assertCanRead(g, user);
    const [enriched] = await this.enrich([g]);
    return enriched;
  }

  async create(dto: CreateGeofenceDto, user: CurrentUser, userId?: string): Promise<any> {
    // tenantId sempre derivado do próprio token, nunca do corpo da requisição — evita
    // que uma franquia crie uma cerca "de rede" (tenant_id NULL) ou em nome de outra.
    // cidadeNome/tenantId do dto são descartados aqui (vieram só pra não estourar o
    // forbidNonWhitelisted, já que o formulário manda o objeto CercaFormValues inteiro).
    const { cidadeNome: _cidadeNome, tenantId: _tenantIdIgnorado, ...campos } = dto;
    const tenantId = user.tenantId ?? null;
    const novo = await this.repo.save(this.repo.create({ ...campos, tenantId, status: dto.status ?? GeofenceStatus.ATIVA }));
    await this.audit(tenantId, userId, 'GEOFENCE_CRIACAO', novo.id);
    this.notifyUrbanChange(novo);
    const [enriched] = await this.enrich([novo]);
    return enriched;
  }

  async update(id: string, dto: UpdateGeofenceDto, user: CurrentUser, userId?: string): Promise<any> {
    const g = await this.repo.findOne({ where: { id } });
    if (!g) throw new NotFoundException('Cerca geográfica não encontrada');
    this.assertCanWrite(g, user);
    // tenantId nunca é alterável por aqui (mudaria o dono da cerca) — só quem chama
    // create()/duplicate() decide o tenant; update() é só edição de conteúdo.
    const { cidadeNome: _cidadeNome, tenantId: _tenantIdIgnorado, ...campos } = dto;
    await this.repo.update(id, campos);
    await this.audit(g.tenantId, userId, 'GEOFENCE_EDICAO', id);
    this.notifyUrbanChange({ ...g, ...campos } as Geofence);
    return this.get(id);
  }

  async duplicate(id: string, user: CurrentUser, userId?: string): Promise<any> {
    const original = await this.repo.findOne({ where: { id } });
    if (!original) throw new NotFoundException('Cerca geográfica não encontrada');
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = original;
    const tenantId = ADMIN_ROLES.includes(user.role as any) ? original.tenantId : (user.tenantId ?? null);
    const copia = await this.repo.save(this.repo.create({ ...rest, tenantId, nome: `${original.nome} • Cópia`, status: GeofenceStatus.INATIVA }));
    await this.audit(tenantId, userId, 'GEOFENCE_DUPLICACAO', copia.id);
    const [enriched] = await this.enrich([copia]);
    return enriched;
  }

  async toggleActive(id: string, user: CurrentUser, userId?: string): Promise<any> {
    const g = await this.repo.findOne({ where: { id } });
    if (!g) throw new NotFoundException('Cerca geográfica não encontrada');
    this.assertCanWrite(g, user);
    const status = g.status === GeofenceStatus.ATIVA ? GeofenceStatus.INATIVA : GeofenceStatus.ATIVA;
    await this.repo.update(id, { status });
    await this.audit(g.tenantId, userId, `GEOFENCE_${status === GeofenceStatus.ATIVA ? 'ATIVACAO' : 'DESATIVACAO'}`, id);
    this.notifyUrbanChange({ ...g, status });
    return this.get(id);
  }

  async remove(id: string, user: CurrentUser, userId?: string): Promise<void> {
    const g = await this.repo.findOne({ where: { id } });
    if (!g) throw new NotFoundException('Cerca geográfica não encontrada');
    this.assertCanWrite(g, user);
    await this.repo.delete(id);
    await this.audit(g.tenantId, userId, 'GEOFENCE_EXCLUSAO', id);
    this.notifyUrbanChange(g);
  }
}
