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

  async findAll(state?: string, cityType?: CityType, status?: CityStatus, page = 1, limit = 50) {
    const q = this.repo.createQueryBuilder('city').where('city.deleted_at IS NULL');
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
  async getStats(tenantId?: string) {
    const base = this.repo.createQueryBuilder('city').where('city.deleted_at IS NULL');
    if (tenantId) base.andWhere('city.tenant_id = :tenantId', { tenantId });

    const [total, ativas, byType] = await Promise.all([
      base.clone().getCount(),
      base.clone().andWhere('city.status = :status', { status: CityStatus.ATIVA }).getCount(),
      base.clone()
        .andWhere('city.status = :status', { status: CityStatus.ATIVA })
        .select('city.city_type', 'type')
        .addSelect('COUNT(*)', 'count')
        .groupBy('city.city_type')
        .getRawMany(),
    ]);

    const porTipo = Object.fromEntries(byType.map((r: any) => [r.type, Number(r.count)]));
    return {
      total,
      ativas,
      proprias: porTipo[CityType.PROPRIA] ?? 0,
      franquias: porTipo[CityType.FRANQUIA] ?? 0,
      whiteLabels: porTipo[CityType.WHITE_LABEL] ?? 0,
    };
  }
}
