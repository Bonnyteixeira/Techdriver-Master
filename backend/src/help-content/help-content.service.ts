import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HelpContent, HelpContentStatus } from './entities/help-content.entity';
import { HelpContentVersion } from './entities/help-content-version.entity';
import { CreateHelpContentDto } from './dto/create-help-content.dto';
import { UpdateHelpContentDto } from './dto/update-help-content.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const CAMPOS_VERSIONADOS = ['titulo', 'descricao', 'exemplo', 'impacto', 'boasPraticas', 'observacoes', 'status'] as const;

function snapshot(entity: HelpContent): Record<string, unknown> {
  const s: Record<string, unknown> = {};
  for (const campo of CAMPOS_VERSIONADOS) s[campo] = entity[campo];
  return s;
}

@Injectable()
export class HelpContentService {
  constructor(
    @InjectRepository(HelpContent)
    private readonly repo: Repository<HelpContent>,
    @InjectRepository(HelpContentVersion)
    private readonly versionsRepo: Repository<HelpContentVersion>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private audit(userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ userId, action, resource: 'help_content', resourceId });
  }

  async findAll(filters?: {
    modulo?: string;
    subpagina?: string;
    campo?: string;
    status?: HelpContentStatus;
    from?: Date;
    to?: Date;
  }): Promise<HelpContent[]> {
    const q = this.repo.createQueryBuilder('h').orderBy('h.modulo', 'ASC').addOrderBy('h.campo', 'ASC');
    if (filters?.modulo) q.andWhere('h.modulo = :modulo', { modulo: filters.modulo });
    if (filters?.subpagina) q.andWhere('h.subpagina = :subpagina', { subpagina: filters.subpagina });
    if (filters?.campo) q.andWhere('h.campo ILIKE :campo', { campo: `%${filters.campo}%` });
    if (filters?.status) q.andWhere('h.status = :status', { status: filters.status });
    if (filters?.from) q.andWhere('h.updated_at >= :from', { from: filters.from });
    if (filters?.to) q.andWhere('h.updated_at <= :to', { to: filters.to });
    return q.getMany();
  }

  async findOne(id: string): Promise<HelpContent> {
    const item = await this.repo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Conteúdo de ajuda não encontrado');
    return item;
  }

  async findByCodigo(codigo: string): Promise<HelpContent | null> {
    return this.repo.findOne({ where: { codigo } });
  }

  async create(dto: CreateHelpContentDto, userId?: string): Promise<HelpContent> {
    const existente = await this.repo.findOne({ where: { codigo: dto.codigo } });
    if (existente) throw new ConflictException('Já existe um conteúdo de ajuda com este código');
    const criado = this.repo.create(dto);
    const salvo = await this.repo.save(criado);
    await this.audit(userId, 'HELP_CONTENT_CRIACAO', salvo.id);
    return salvo;
  }

  private async applyChange(id: string, dto: UpdateHelpContentDto, userId: string | undefined, action: string): Promise<HelpContent> {
    const atual = await this.findOne(id);
    const anterior = snapshot(atual);
    Object.assign(atual, dto);
    const salvo = await this.repo.save(atual);
    await this.versionsRepo.save(
      this.versionsRepo.create({ helpContentId: id, userId, conteudoAnterior: anterior, conteudoNovo: snapshot(salvo) }),
    );
    await this.audit(userId, action, id);
    return salvo;
  }

  async update(id: string, dto: UpdateHelpContentDto, userId?: string): Promise<HelpContent> {
    return this.applyChange(id, dto, userId, 'HELP_CONTENT_EDICAO');
  }

  async setStatus(id: string, status: HelpContentStatus, userId?: string): Promise<HelpContent> {
    return this.applyChange(id, { status }, userId, status === 'ATIVO' ? 'HELP_CONTENT_ATIVACAO' : 'HELP_CONTENT_DESATIVACAO');
  }

  async findVersions(helpContentId: string): Promise<HelpContentVersion[]> {
    return this.versionsRepo.find({ where: { helpContentId }, order: { createdAt: 'DESC' } });
  }
}
