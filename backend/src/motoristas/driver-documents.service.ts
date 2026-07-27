import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DriverDocument, DriverDocumentStatus } from './entities/driver-document.entity';
import { CreateDriverDocumentDto } from './dto/create-driver-document.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MotoristasService } from './motoristas.service';
import { DriverDocumentTypesService } from './driver-document-types.service';

export interface DriverDocumentView extends DriverDocument {
  motoristaNome: string;
  tipoDocumentoNome: string;
}

@Injectable()
export class DriverDocumentsService {
  constructor(
    @InjectRepository(DriverDocument)
    private readonly repo: Repository<DriverDocument>,
    private readonly auditLogsService: AuditLogsService,
    private readonly motoristasService: MotoristasService,
    private readonly documentTypesService: DriverDocumentTypesService,
  ) {}

  private async withNomes(docs: DriverDocument[]): Promise<DriverDocumentView[]> {
    const motoristaIds = [...new Set(docs.map((d) => d.motoristaId))];
    const tipoIds = [...new Set(docs.map((d) => d.tipoDocumentoId))];
    const [motoristas, tipos] = await Promise.all([
      Promise.all(motoristaIds.map((id) => this.motoristasService.findOne(id).catch(() => null))),
      Promise.all(tipoIds.map((id) => this.documentTypesService.findOne(id).catch(() => null))),
    ]);
    const nomeMotorista = new Map(motoristas.filter(Boolean).map((m) => [m!.id, m!.name]));
    const nomeTipo = new Map(tipos.filter(Boolean).map((t) => [t!.id, t!.nome]));
    return docs.map((d) => ({
      ...d,
      motoristaNome: nomeMotorista.get(d.motoristaId) ?? '—',
      tipoDocumentoNome: nomeTipo.get(d.tipoDocumentoId) ?? '—',
    }));
  }

  async list(tenantId: string | null, status?: DriverDocumentStatus): Promise<DriverDocumentView[]> {
    const where: Record<string, unknown> = {};
    if (tenantId) where.tenantId = tenantId;
    if (status) where.status = status;
    const docs = await this.repo.find({ where, order: { createdAt: 'DESC' } });
    return this.withNomes(docs);
  }

  async findOne(id: string): Promise<DriverDocument> {
    const doc = await this.repo.findOne({ where: { id } });
    if (!doc) throw new NotFoundException('Documento não encontrado');
    return doc;
  }

  // Envio em nome do motorista (upload feito pelo painel administrativo — o
  // app mobile do motorista, quando existir, poderá chamar a mesma rota).
  async create(dto: CreateDriverDocumentDto, userId?: string): Promise<DriverDocument> {
    const motorista = await this.motoristasService.findOne(dto.motoristaId);
    await this.documentTypesService.findOne(dto.tipoDocumentoId);
    const doc = this.repo.create({ ...dto, tenantId: motorista.tenantId, status: DriverDocumentStatus.PENDENTE });
    const saved = await this.repo.save(doc);
    void this.auditLogsService.log({ tenantId: motorista.tenantId, userId, action: 'UPLOAD_DOCUMENTO', resource: 'motorista', resourceId: motorista.id, metadata: { descricao: `Documento enviado para análise (${motorista.name})`, documentoId: saved.id } });
    return saved;
  }

  async decidir(id: string, status: 'APROVADO' | 'REPROVADO', motivoReprovacao: string | undefined, userId?: string): Promise<DriverDocument> {
    const doc = await this.findOne(id);
    await this.repo.update(id, { status: status as DriverDocumentStatus, motivoReprovacao: motivoReprovacao ?? null });
    const atualizado = await this.findOne(id);
    const motorista = await this.motoristasService.findOne(doc.motoristaId);
    void this.auditLogsService.log({
      tenantId: doc.tenantId,
      userId,
      action: status === 'APROVADO' ? 'APROVACAO' : 'REPROVACAO',
      resource: 'motorista',
      resourceId: doc.motoristaId,
      metadata: { descricao: `Documento ${status === 'APROVADO' ? 'aprovado' : 'reprovado'} (${motorista.name})`, documentoId: id, motivoReprovacao },
    });
    return atualizado;
  }

  async solicitarReenvio(id: string, userId?: string): Promise<DriverDocument> {
    return this.decidir(id, 'REPROVADO', 'Reenvio solicitado — verifique a legibilidade do arquivo.', userId);
  }
}
