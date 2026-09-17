import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Contract, ContractStatus } from './entities/contract.entity';
import { CreateContractDto } from './dto/create-contract.dto';
import { UpdateContractDto } from './dto/update-contract.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

// Auditoria Enterprise Platinum (Fase 4) — achado real reproduzido ao vivo:
// findAll() devolvia o resultado inteiro sem limite algum; a 1M de linhas
// isso estourou o statement_timeout do Postgres (30s) — uma query que nunca
// termina, não só "lenta". Este teto não muda nenhum comportamento real hoje
// (o maior tenant real tem dezenas de contratos, bem abaixo do limite).
const FIND_ALL_MAX_ROWS = 1000;

@Injectable()
export class ContractsService {
  constructor(
    @InjectRepository(Contract)
    private readonly repo: Repository<Contract>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private audit(tenantId: string | null | undefined, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action, resource: 'contracts', resourceId });
  }

  async findAll(filters?: { tenantId?: string; contractType?: string; status?: ContractStatus }): Promise<Contract[]> {
    const where: any = {};
    if (filters?.tenantId) where.tenantId = filters.tenantId;
    if (filters?.contractType) where.contractType = filters.contractType;
    if (filters?.status) where.status = filters.status;
    return this.repo.find({ where, order: { createdAt: 'DESC' }, take: FIND_ALL_MAX_ROWS });
  }

  async findOne(id: string): Promise<Contract> {
    const contract = await this.repo.findOne({ where: { id } });
    if (!contract) throw new NotFoundException('Contrato não encontrado');
    return contract;
  }

  async create(dto: CreateContractDto, createdBy: string): Promise<Contract> {
    const contract = this.repo.create({ ...dto, createdBy, version: 1 });
    const saved = await this.repo.save(contract);
    await this.audit(saved.tenantId, createdBy, 'CONTRACT_CRIACAO', saved.id);
    return saved;
  }

  async update(id: string, dto: UpdateContractDto, userId?: string): Promise<Contract> {
    const contract = await this.findOne(id);
    // Defesa em profundidade — mesmo achado/correção de MarketingService: o
    // whitelist do ValidationPipe (UpdateContractDto já omite tenantId) barra
    // isto na borda HTTP, mas o service nunca deveria depender só do DTO pra
    // garantir que uma edição não move o contrato de tenant. `id`/`tenantId`
    // nunca são mutáveis via update, mesmo que alguém chame o service direto.
    const { id: _ignoredId, tenantId: _ignoredTenantId, ...safeDto } = dto as UpdateContractDto & { id?: unknown; tenantId?: unknown };
    Object.assign(contract, safeDto);
    const saved = await this.repo.save(contract);
    await this.audit(saved.tenantId, userId, 'CONTRACT_EDICAO', id);
    return saved;
  }

  async sign(id: string, userId?: string): Promise<Contract> {
    const contract = await this.findOne(id);
    contract.signedAt = new Date();
    contract.status = ContractStatus.ATIVO;
    const saved = await this.repo.save(contract);
    await this.audit(saved.tenantId, userId, 'CONTRACT_ASSINATURA', id);
    return saved;
  }

  async renew(id: string, expiresAt: Date, userId?: string): Promise<Contract> {
    const contract = await this.findOne(id);
    const renewed = this.repo.create({
      ...contract,
      id: undefined,
      version: contract.version + 1,
      status: ContractStatus.ATIVO,
      startsAt: new Date(),
      expiresAt,
      signedAt: null,
      createdAt: undefined,
      updatedAt: undefined,
    });
    await this.repo.update(id, { status: ContractStatus.RENOVADO });
    const saved = await this.repo.save(renewed);
    await this.audit(saved.tenantId, userId, 'CONTRACT_RENOVACAO', saved.id);
    return saved;
  }

  async updateStatus(id: string, status: ContractStatus, userId?: string): Promise<Contract> {
    await this.repo.update(id, { status });
    const updated = await this.findOne(id);
    await this.audit(updated.tenantId, userId, `CONTRACT_STATUS_${status}`, id);
    return updated;
  }

  async remove(id: string, userId?: string): Promise<void> {
    const contract = await this.findOne(id);
    await this.repo.delete(id);
    await this.audit(contract.tenantId, userId, 'CONTRACT_EXCLUSAO', id);
  }

  async checkExpiring(daysAhead = 30): Promise<Contract[]> {
    const limit = new Date();
    limit.setDate(limit.getDate() + daysAhead);
    return this.repo
      .createQueryBuilder('c')
      .where('c.status = :status', { status: ContractStatus.ATIVO })
      .andWhere('c.expires_at IS NOT NULL')
      .andWhere('c.expires_at <= :limit', { limit })
      .getMany();
  }
}
