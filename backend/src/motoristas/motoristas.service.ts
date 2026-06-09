import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Motorista, MotoristaSatus } from './entities/motorista.entity';
import { CreateMotoristaDto } from './dto/create-motorista.dto';
import { UpdateMotoristaDto } from './dto/update-motorista.dto';
import { EmailService } from '../email/email.service';
import { LgpdService } from '../lgpd/lgpd.service';

@Injectable()
export class MotoristasService {
  constructor(
    @InjectRepository(Motorista)
    private readonly motoristasRepository: Repository<Motorista>,
    private readonly emailService: EmailService,
    private readonly lgpdService: LgpdService,
  ) {}

  async findAll(tenantId?: string, status?: MotoristaSatus, page = 1, limit = 20) {
    const query = this.motoristasRepository
      .createQueryBuilder('m')
      .where('m.deleted_at IS NULL');

    if (tenantId) query.andWhere('m.tenant_id = :tenantId', { tenantId });
    if (status) query.andWhere('m.status = :status', { status });

    const total = await query.getCount();
    const data = await query
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('m.created_at', 'DESC')
      .getMany();

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string): Promise<Motorista> {
    const motorista = await this.motoristasRepository.findOne({ where: { id } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado');
    return motorista;
  }

  async create(dto: CreateMotoristaDto): Promise<Motorista> {
    const existingEmail = await this.motoristasRepository.findOne({ where: { email: dto.email } });
    if (existingEmail) throw new ConflictException('E-mail já cadastrado');

    const existingCpf = await this.motoristasRepository.findOne({ where: { cpf: dto.cpf } });
    if (existingCpf) throw new ConflictException('CPF já cadastrado');

    const motorista = this.motoristasRepository.create(dto);
    const saved = await this.motoristasRepository.save(motorista);
    // RN-LGPD-001: registrar consentimento no momento do cadastro
    void this.lgpdService.recordConsent({ userId: saved.id, tenantId: saved.tenantId, termVersion: '1.0' });
    return saved;
  }

  async update(id: string, dto: UpdateMotoristaDto): Promise<Motorista> {
    await this.findOne(id);
    await this.motoristasRepository.update(id, dto);
    return this.findOne(id);
  }

  async softDelete(id: string): Promise<void> {
    await this.findOne(id);
    await this.motoristasRepository.softDelete(id);
  }

  async activate(id: string): Promise<Motorista> {
    await this.findOne(id);
    await this.motoristasRepository.update(id, { status: MotoristaSatus.ATIVO, suspensionReason: null });
    return this.findOne(id);
  }

  async suspend(id: string, reason: string): Promise<Motorista> {
    await this.findOne(id);
    await this.motoristasRepository.update(id, { status: MotoristaSatus.SUSPENSO, suspensionReason: reason });
    return this.findOne(id);
  }

  async block(id: string, reason: string): Promise<Motorista> {
    await this.findOne(id);
    await this.motoristasRepository.update(id, { status: MotoristaSatus.BLOQUEADO, suspensionReason: reason });
    return this.findOne(id);
  }

  async approve(id: string): Promise<Motorista> {
    await this.findOne(id);
    await this.motoristasRepository.update(id, { status: MotoristaSatus.ATIVO });
    const motorista = await this.findOne(id);
    void this.emailService.motoristaAprovado(motorista.email, motorista.name);
    return motorista;
  }

  async setOnlineStatus(id: string, onlineStatus: 'ONLINE' | 'OFFLINE' | 'BUSY'): Promise<Motorista> {
    await this.findOne(id);
    await this.motoristasRepository.update(id, { onlineStatus } as any);
    return this.findOne(id);
  }

  async addDocument(id: string, documentType: string, documentUrl: string): Promise<Motorista> {
    await this.findOne(id);
    const fieldMap: Record<string, string> = {
      cnh_front: 'cnhFrontUrl',
      cnh_back: 'cnhBackUrl',
      address_proof: 'addressProofUrl',
      profile_photo: 'profilePhotoUrl',
    };
    const field = fieldMap[documentType];
    if (field) await this.motoristasRepository.update(id, { [field]: documentUrl } as any);
    await this.motoristasRepository.update(id, { status: MotoristaSatus.EM_ANALISE });
    return this.findOne(id);
  }

  async getStats(tenantId?: string) {
    const query = this.motoristasRepository
      .createQueryBuilder('m')
      .where('m.deleted_at IS NULL');

    if (tenantId) query.andWhere('m.tenant_id = :tenantId', { tenantId });

    const [total, ativos, pendentes, suspensos] = await Promise.all([
      query.getCount(),
      query.clone().andWhere('m.status = :s', { s: MotoristaSatus.ATIVO }).getCount(),
      query.clone().andWhere('m.status = :s', { s: MotoristaSatus.PENDENTE }).getCount(),
      query.clone().andWhere('m.status = :s', { s: MotoristaSatus.SUSPENSO }).getCount(),
    ]);

    return { total, ativos, pendentes, suspensos };
  }
}
