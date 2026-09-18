import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { City, CityStatus, CityType } from './entities/city.entity';
import { CreateCityDto } from './dto/create-city.dto';
import { UpdateCityDto } from './dto/update-city.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

@Injectable()
export class CitiesService {
  constructor(
    @InjectRepository(City)
    private readonly repo: Repository<City>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  // GATE IA & INSIGHTS (segurança) — `tenantId` é o ÚLTIMO parâmetro (opcional,
  // default undefined) de propósito: master.controller.ts (rota Matriz-only
  // /master/cities) já chama este método posicionalmente sem ele, e deve
  // continuar enxergando a rede inteira sem precisar mudar a chamada. Só
  // CitiesController.findAll (rota de franquia) passa o 6º argumento —
  // resolvido via resolveTenantScope, igual ao resto da plataforma — pra
  // consertar o vazamento cross-tenant: antes, TENANT_ADMIN/MANAGER/FRANCHISEE
  // liam `GET /cities` sem NENHUM filtro de tenant e enxergavam o catálogo de
  // cidades de TODAS as franquias da rede (tenantId, radiusKm, suspensionReason
  // inclusive), o mesmo dado que RN-PM-001 trata como sensível o bastante pra
  // exigir motivo+auditoria em toda transferência.
  async findAll(state?: string, cityType?: CityType, status?: CityStatus, page = 1, limit = 50, tenantId?: string) {
    const q = this.repo.createQueryBuilder('city').where('city.deleted_at IS NULL');
    if (tenantId) q.andWhere('city.tenant_id = :tenantId', { tenantId });
    if (state) q.andWhere('city.state = :state', { state: state.toUpperCase() });
    if (cityType) q.andWhere('city.city_type = :cityType', { cityType });
    if (status) q.andWhere('city.status = :status', { status });
    const total = await q.getCount();
    const data = await q.skip((page - 1) * limit).take(limit).orderBy('city.name', 'ASC').getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string): Promise<City> {
    const city = await this.repo.findOne({ where: { id } });
    if (!city) throw new NotFoundException('Cidade não encontrada');
    return city;
  }

  async findByState(uf: string): Promise<City[]> {
    return this.repo.find({ where: { state: uf.toUpperCase(), status: CityStatus.ATIVA } });
  }

  // Lookup em lote (não lança se algum id não existir) — usado por módulos que
  // resolvem cidadeNome por referência em vez de denormalizar a coluna (Cercas
  // Geográficas, mesmo padrão do Corporativo/Central de Despacho para nomes).
  async findByIds(ids: string[]): Promise<City[]> {
    if (ids.length === 0) return [];
    return this.repo.createQueryBuilder('city').where('city.id IN (:...ids)', { ids: [...new Set(ids)] }).getMany();
  }

  async create(dto: CreateCityDto): Promise<City> {
    const existing = await this.repo.findOne({ where: { name: dto.name, state: dto.state.toUpperCase() } });
    if (existing) throw new ConflictException('Cidade já cadastrada neste estado');
    const city = this.repo.create({ ...dto, state: dto.state.toUpperCase() });
    return this.repo.save(city);
  }

  async update(id: string, dto: UpdateCityDto): Promise<City> {
    await this.findOne(id);
    await this.repo.update(id, dto);
    return this.findOne(id);
  }

  async activate(id: string): Promise<City> {
    await this.findOne(id);
    await this.repo.update(id, { status: CityStatus.ATIVA, suspensionReason: null });
    return this.findOne(id);
  }

  async deactivate(id: string, reason: string): Promise<City> {
    await this.findOne(id);
    await this.repo.update(id, { status: CityStatus.INATIVA, suspensionReason: reason });
    return this.findOne(id);
  }

  // RN-PM-001: transferir uma cidade entre tenants é uma ação sensível (afeta o
  // isolamento multi-tenant de todo mundo operando naquela cidade) — sempre auditada.
  // `reason` é exigido pela API por governança (fica registrado fora do banco, na
  // requisição em si/logs de acesso); `audit_logs` ainda não tem uma coluna de texto
  // livre para anexar o motivo à entrada — ver doc/ROADMAP.md se isso virar necessidade.
  async transfer(id: string, tenantId: string, reason: string, userId?: string): Promise<City> {
    await this.findOne(id);
    await this.repo.update(id, { tenantId });

    await this.auditLogsService.log({
      tenantId,
      userId,
      action: `CITY_TRANSFERRED (${reason})`,
      resource: 'cities',
      resourceId: id,
    });

    return this.findOne(id);
  }

  async softDelete(id: string): Promise<void> {
    await this.findOne(id);
    await this.repo.softDelete(id);
  }

  // tenantId ausente = visão global (Matriz). O frontend (estatisticasCidades) sempre
  // manda tenantId quando disponível — antes este método o ignorava e todo tenant via
  // as mesmas contagens globais no card "Cidades Operando" do Dashboard Corporativo.
  // Sprint de Hardening do Dashboard — Etapa 4. A tabela `cities` não é
  // populada por nenhum fluxo do Painel Master (o wizard de franquia grava
  // `tenants.city`), então este stat — que alimenta o card "Cidades Operando" —
  // é derivado de `tenants`: uma "cidade operando" é uma cidade distinta com
  // pelo menos uma franquia ATIVO. Mesma fonte usada por public-locations e
  // pelo GET /dashboard-corporativo/executivo.
  async getStats(tenantId?: string) {
    const manager = this.repo.manager;
    const scope = tenantId ? 'AND t.id = $1' : '';
    const params = tenantId ? [tenantId] : [];

    const [row] = await manager.query(
      `SELECT
         COUNT(DISTINCT LOWER(TRIM(t.city))) FILTER (WHERE t.city IS NOT NULL AND TRIM(t.city) <> '') AS total,
         COUNT(DISTINCT LOWER(TRIM(t.city))) FILTER (WHERE t.status = 'ATIVO' AND t.city IS NOT NULL AND TRIM(t.city) <> '') AS ativas,
         COUNT(DISTINCT LOWER(TRIM(t.city))) FILTER (WHERE t.status = 'ATIVO' AND t.tenant_type = 'PROPRIA' AND t.city IS NOT NULL AND TRIM(t.city) <> '') AS proprias,
         COUNT(DISTINCT LOWER(TRIM(t.city))) FILTER (WHERE t.status = 'ATIVO' AND t.tenant_type = 'FRANQUIA' AND t.city IS NOT NULL AND TRIM(t.city) <> '') AS franquias,
         COUNT(DISTINCT LOWER(TRIM(t.city))) FILTER (WHERE t.status = 'ATIVO' AND t.tenant_type = 'WHITE_LABEL' AND t.city IS NOT NULL AND TRIM(t.city) <> '') AS white_labels
       FROM tenants t
       WHERE t.deleted_at IS NULL ${scope}`,
      params,
    );

    return {
      total: Number(row?.total ?? 0),
      ativas: Number(row?.ativas ?? 0),
      proprias: Number(row?.proprias ?? 0),
      franquias: Number(row?.franquias ?? 0),
      whiteLabels: Number(row?.white_labels ?? 0),
    };
  }
}
