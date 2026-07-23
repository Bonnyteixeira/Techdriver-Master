import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Contract, ContractStatus } from './entities/contract.entity';
import { CreateContractDto } from './dto/create-contract.dto';

@Injectable()
export class ContractsService {
  constructor(
    @InjectRepository(Contract)
    private readonly repo: Repository<Contract>,
  ) {}

  async findAll(filters?: { tenantId?: string; contractType?: string; status?: ContractStatus }): Promise<Contract[]> {
    const where: any = {};
    if (filters?.tenantId) where.tenantId = filters.tenantId;
    if (filters?.contractType) where.contractType = filters.contractType;
    if (filters?.status) where.status = filters.status;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<Contract> {
    const contract = await this.repo.findOne({ where: { id } });
    if (!contract) throw new NotFoundException('Contrato não encontrado');
    return contract;
  }

  async create(dto: CreateContractDto, createdBy: string): Promise<Contract> {
    const contract = this.repo.create({ ...dto, createdBy, version: 1 });
    return this.repo.save(contract);
  }

  async update(id: string, dto: Partial<CreateContractDto>): Promise<Contract> {
    const contract = await this.findOne(id);
    Object.assign(contract, dto);
    return this.repo.save(contract);
  }

  async sign(id: string): Promise<Contract> {
    const contract = await this.findOne(id);
    contract.signedAt = new Date();
    contract.status = ContractStatus.ATIVO;
    return this.repo.save(contract);
  }

  async renew(id: string, expiresAt: Date): Promise<Contract> {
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
    return this.repo.save(renewed);
  }

  async updateStatus(id: string, status: ContractStatus): Promise<Contract> {
    await this.repo.update(id, { status });
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.repo.delete(id);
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
