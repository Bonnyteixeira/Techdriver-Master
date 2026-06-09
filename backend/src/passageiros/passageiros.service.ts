import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Passageiro, PassageiroStatus } from './entities/passageiro.entity';
import { CreatePassageiroDto } from './dto/create-passageiro.dto';
import { UpdatePassageiroDto } from './dto/update-passageiro.dto';
import { LgpdService } from '../lgpd/lgpd.service';

@Injectable()
export class PassageirosService {
  constructor(
    @InjectRepository(Passageiro)
    private readonly passageirosRepository: Repository<Passageiro>,
    private readonly lgpdService: LgpdService,
  ) {}

  async findAll(tenantId?: string, status?: PassageiroStatus, page = 1, limit = 20) {
    const query = this.passageirosRepository
      .createQueryBuilder('p')
      .where('p.deleted_at IS NULL');

    if (tenantId) query.andWhere('p.tenant_id = :tenantId', { tenantId });
    if (status) query.andWhere('p.status = :status', { status });

    const total = await query.getCount();
    const data = await query
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('p.created_at', 'DESC')
      .getMany();

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string): Promise<Passageiro> {
    const passageiro = await this.passageirosRepository.findOne({ where: { id } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado');
    return passageiro;
  }

  async create(dto: CreatePassageiroDto): Promise<Passageiro> {
    const existing = await this.passageirosRepository.findOne({ where: { email: dto.email } });
    if (existing) throw new ConflictException('E-mail já cadastrado');

    const referralCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    const passageiro = this.passageirosRepository.create({ ...dto, referralCode });
    const saved = await this.passageirosRepository.save(passageiro);
    // RN-LGPD-001: registrar consentimento no momento do cadastro
    void this.lgpdService.recordConsent({ userId: saved.id, tenantId: saved.tenantId, termVersion: '1.0' });
    return saved;
  }

  async update(id: string, dto: UpdatePassageiroDto): Promise<Passageiro> {
    await this.findOne(id);
    await this.passageirosRepository.update(id, dto);
    return this.findOne(id);
  }

  async softDelete(id: string): Promise<void> {
    await this.findOne(id);
    await this.passageirosRepository.softDelete(id);
  }

  async block(id: string, reason: string): Promise<Passageiro> {
    await this.findOne(id);
    await this.passageirosRepository.update(id, { status: PassageiroStatus.BLOQUEADO, blockReason: reason });
    return this.findOne(id);
  }

  async activate(id: string): Promise<Passageiro> {
    await this.findOne(id);
    await this.passageirosRepository.update(id, { status: PassageiroStatus.ATIVO, blockReason: null });
    return this.findOne(id);
  }

  async getStats(tenantId?: string) {
    const query = this.passageirosRepository
      .createQueryBuilder('p')
      .where('p.deleted_at IS NULL');

    if (tenantId) query.andWhere('p.tenant_id = :tenantId', { tenantId });

    const [total, ativos, bloqueados] = await Promise.all([
      query.getCount(),
      query.clone().andWhere('p.status = :s', { s: PassageiroStatus.ATIVO }).getCount(),
      query.clone().andWhere('p.status = :s', { s: PassageiroStatus.BLOQUEADO }).getCount(),
    ]);

    return { total, ativos, bloqueados };
  }
}
