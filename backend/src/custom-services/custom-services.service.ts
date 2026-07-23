import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CustomService, CustomServiceStatus } from './entities/custom-service.entity';
import { CustomServiceCategory } from './entities/custom-service-category.entity';
import { CreateCustomServiceDto, UpdateCustomServiceDto, CreateCustomServiceCategoryDto, UpdateCustomServiceCategoryDto } from './dto/custom-service.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

export interface ResumoServicos {
  total: number;
  ativos: number;
  inativos: number;
  arquivados: number;
  receitaTotal: number;
  receitaMotoristas: number;
  receitaFranquias: number;
  receitaMatriz: number;
  corridasComServicos: number;
  taxaUtilizacao: number;
  maisUtilizado: string | null;
}

@Injectable()
export class CustomServicesService {
  constructor(
    @InjectRepository(CustomService)
    private readonly repo: Repository<CustomService>,

    @InjectRepository(CustomServiceCategory)
    private readonly categoryRepo: Repository<CustomServiceCategory>,

    private readonly auditLogsService: AuditLogsService,
  ) {}

  // ─── Categorias ───────────────────────────────────────────────────────────

  async listCategories(tenantId?: string): Promise<CustomServiceCategory[]> {
    const q = this.categoryRepo.createQueryBuilder('c').orderBy('c.ordem', 'ASC');
    if (tenantId) q.where('c.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createCategory(tenantId: string, dto: CreateCustomServiceCategoryDto): Promise<CustomServiceCategory> {
    return this.categoryRepo.save(this.categoryRepo.create({ ...dto, tenantId }));
  }

  async updateCategory(id: string, dto: UpdateCustomServiceCategoryDto): Promise<CustomServiceCategory> {
    const cat = await this.categoryRepo.findOne({ where: { id } });
    if (!cat) throw new NotFoundException('Categoria não encontrada');
    await this.categoryRepo.update(id, dto);
    return { ...cat, ...dto };
  }

  async removeCategory(id: string): Promise<void> {
    await this.categoryRepo.delete(id);
  }

  // ─── Serviços ─────────────────────────────────────────────────────────────

  async list(tenantId?: string): Promise<CustomService[]> {
    const q = this.repo.createQueryBuilder('s').orderBy('s.ordem', 'ASC');
    if (tenantId) q.where('s.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async get(id: string): Promise<CustomService> {
    const svc = await this.repo.findOne({ where: { id } });
    if (!svc) throw new NotFoundException('Serviço não encontrado');
    return svc;
  }

  async create(tenantId: string, dto: CreateCustomServiceDto, userId?: string): Promise<CustomService> {
    const novo = await this.repo.save(this.repo.create({ ...dto, tenantId }));
    await this.auditLogsService.log({ tenantId, userId, action: 'CUSTOM_SERVICE_CRIACAO', resource: 'custom_service', resourceId: novo.id });
    return novo;
  }

  async update(id: string, dto: UpdateCustomServiceDto, userId?: string, action = 'CUSTOM_SERVICE_EDICAO'): Promise<CustomService> {
    const svc = await this.get(id);
    // `config` é JSONB — TypeORM .update() substitui a coluna inteira, então
    // um patch parcial (ex.: só mudou o nome) não pode mandar um config
    // truncado sem perder o resto (precificação, compatibilidade etc.).
    // Sempre fundir com o config já salvo.
    const merged = dto.config ? { ...dto, config: { ...svc.config, ...dto.config } } : dto;
    await this.repo.update(id, merged);
    await this.auditLogsService.log({ tenantId: svc.tenantId, userId, action, resource: 'custom_service', resourceId: id });
    return this.get(id);
  }

  async setStatus(id: string, status: CustomServiceStatus, userId?: string): Promise<CustomService> {
    const action = status === CustomServiceStatus.ATIVO ? 'CUSTOM_SERVICE_ATIVACAO'
      : status === CustomServiceStatus.ARQUIVADO ? 'CUSTOM_SERVICE_ARQUIVAMENTO' : 'CUSTOM_SERVICE_DESATIVACAO';
    return this.update(id, { status }, userId, action);
  }

  async duplicate(id: string, userId?: string): Promise<CustomService> {
    const orig = await this.get(id);
    const copia = await this.repo.save(this.repo.create({
      ...orig, id: undefined, nome: `${orig.nome} (cópia)`, codigo: orig.codigo ? `${orig.codigo}-2` : undefined,
      utilizacao: 0, receita: 0,
    }));
    await this.auditLogsService.log({ tenantId: orig.tenantId, userId, action: 'CUSTOM_SERVICE_DUPLICACAO', resource: 'custom_service', resourceId: copia.id });
    return copia;
  }

  async remove(id: string, userId?: string): Promise<void> {
    const svc = await this.get(id);
    await this.repo.delete(id);
    await this.auditLogsService.log({ tenantId: svc.tenantId, userId, action: 'CUSTOM_SERVICE_EXCLUSAO', resource: 'custom_service', resourceId: id });
  }

  // ─── Resumo ───────────────────────────────────────────────────────────────
  // distribuição financeira lida do JSON config.distribuicao (mesma regra do
  // antigo mock): { modo: 'FIXO'|'PERCENTUAL'|'HIBRIDO', motorista, franquia, matriz }.
  async resumo(tenantId?: string): Promise<ResumoServicos> {
    const servicos = await this.list(tenantId);
    const ativos = servicos.filter((s) => s.status === CustomServiceStatus.ATIVO);
    const receitaTotal = servicos.reduce((acc, s) => acc + Number(s.receita), 0);
    const corridas = servicos.reduce((acc, s) => acc + s.utilizacao, 0);

    const distribuicaoDe = (s: CustomService) => (s.config?.distribuicao as any) ?? { modo: 'PERCENTUAL', motorista: 70, franquia: 20, matriz: 10 };
    const receitaMotoristas = servicos.reduce((acc, s) => { const d = distribuicaoDe(s); return acc + Number(s.receita) * (d.modo === 'FIXO' ? 0.7 : (d.motorista ?? 70) / 100); }, 0);
    const receitaFranquias = servicos.reduce((acc, s) => { const d = distribuicaoDe(s); return acc + Number(s.receita) * (d.modo === 'FIXO' ? 0.2 : (d.franquia ?? 20) / 100); }, 0);
    const receitaMatriz = servicos.reduce((acc, s) => { const d = distribuicaoDe(s); return acc + Number(s.receita) * (d.modo === 'FIXO' ? 0.1 : (d.matriz ?? 10) / 100); }, 0);
    const maisUtilizado = [...servicos].sort((a, b) => b.utilizacao - a.utilizacao)[0] ?? null;

    return {
      total: servicos.length,
      ativos: ativos.length,
      inativos: servicos.filter((s) => s.status === CustomServiceStatus.INATIVO).length,
      arquivados: servicos.filter((s) => s.status === CustomServiceStatus.ARQUIVADO).length,
      receitaTotal, receitaMotoristas, receitaFranquias, receitaMatriz,
      corridasComServicos: corridas,
      taxaUtilizacao: servicos.length ? Math.round((ativos.length / servicos.length) * 100) : 0,
      maisUtilizado: maisUtilizado?.nome ?? null,
    };
  }
}
