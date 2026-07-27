import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DriverDocumentType } from './entities/driver-document-type.entity';
import { CreateDriverDocumentTypeDto } from './dto/create-driver-document-type.dto';
import { UpdateDriverDocumentTypeDto } from './dto/update-driver-document-type.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

@Injectable()
export class DriverDocumentTypesService {
  constructor(
    @InjectRepository(DriverDocumentType)
    private readonly repo: Repository<DriverDocumentType>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async list(tenantId: string | null): Promise<DriverDocumentType[]> {
    const where = tenantId ? { tenantId } : {};
    return this.repo.find({ where, order: { ordem: 'ASC' } });
  }

  async findOne(id: string): Promise<DriverDocumentType> {
    const tipo = await this.repo.findOne({ where: { id } });
    if (!tipo) throw new NotFoundException('Tipo de documento não encontrado');
    return tipo;
  }

  async create(tenantId: string, dto: CreateDriverDocumentTypeDto, userId?: string): Promise<DriverDocumentType> {
    const tipo = this.repo.create({ ...dto, tenantId });
    const saved = await this.repo.save(tipo);
    void this.auditLogsService.log({ tenantId, userId, action: 'DRIVER_DOCUMENT_TYPE_CRIACAO', resource: 'driver_document_type', resourceId: saved.id, metadata: { nome: saved.nome } });
    return saved;
  }

  async update(id: string, dto: UpdateDriverDocumentTypeDto, userId?: string): Promise<DriverDocumentType> {
    const atual = await this.findOne(id);
    await this.repo.update(id, dto);
    const atualizado = await this.findOne(id);
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId, action: 'DRIVER_DOCUMENT_TYPE_EDICAO', resource: 'driver_document_type', resourceId: id });
    return atualizado;
  }

  async remove(id: string, userId?: string): Promise<void> {
    const atual = await this.findOne(id);
    await this.repo.delete(id);
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId, action: 'DRIVER_DOCUMENT_TYPE_EXCLUSAO', resource: 'driver_document_type', resourceId: id });
  }
}
