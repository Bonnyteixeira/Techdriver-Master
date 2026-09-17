import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JuridicoDocumento, TipoJuridicoDocumento } from './entities/juridico-documento.entity';
import { CreateJuridicoDocumentoDto } from './dto/create-juridico-documento.dto';
import { UpdateJuridicoDocumentoDto } from './dto/update-juridico-documento.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

// Auditoria Enterprise Platinum (Fase 4) — mesmo achado do ContractsService:
// teto de segurança para não devolver resultado ilimitado (e não estourar o
// statement_timeout a volumes grandes). Não muda comportamento real hoje.
const FIND_ALL_MAX_ROWS = 1000;

@Injectable()
export class JuridicoDocumentosService {
  constructor(
    @InjectRepository(JuridicoDocumento)
    private readonly repo: Repository<JuridicoDocumento>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async findAll(tenantId?: string, tipo?: TipoJuridicoDocumento): Promise<JuridicoDocumento[]> {
    const where: Record<string, unknown> = {};
    if (tenantId) where.tenantId = tenantId;
    if (tipo) where.tipo = tipo;
    return this.repo.find({ where, order: { createdAt: 'DESC' }, take: FIND_ALL_MAX_ROWS });
  }

  async findOne(id: string): Promise<JuridicoDocumento> {
    const doc = await this.repo.findOne({ where: { id } });
    if (!doc) throw new NotFoundException('Documento não encontrado');
    return doc;
  }

  // Só TERMO usa essa regra: uma nova versão marcada como ativa desativa
  // automaticamente as anteriores do mesmo `metadata.tipoTermo` no mesmo tenant
  // (mesmo comportamento do protótipo local que ela substitui).
  private async desativarVersoesAnteriores(tenantId: string, tipoTermo: unknown): Promise<void> {
    const anteriores = await this.repo.find({ where: { tenantId, tipo: TipoJuridicoDocumento.TERMO, ativo: true } });
    const alvo = anteriores.filter((d) => d.metadata?.tipoTermo === tipoTermo);
    if (alvo.length === 0) return;
    await Promise.all(alvo.map((d) => this.repo.update(d.id, { ativo: false })));
  }

  async create(dto: CreateJuridicoDocumentoDto, userId?: string): Promise<JuridicoDocumento> {
    if (dto.tipo === TipoJuridicoDocumento.TERMO && dto.ativo !== false) {
      await this.desativarVersoesAnteriores(dto.tenantId, dto.metadata?.tipoTermo);
    }
    const doc = this.repo.create(dto);
    const saved = await this.repo.save(doc);
    void this.auditLogsService.log({
      tenantId: saved.tenantId,
      userId,
      action: `JURIDICO_${saved.tipo}_CRIACAO`,
      resource: 'juridico_documentos',
      resourceId: saved.id,
    });
    return saved;
  }

  async update(id: string, dto: UpdateJuridicoDocumentoDto, userId?: string): Promise<JuridicoDocumento> {
    const doc = await this.findOne(id);
    await this.repo.update(id, dto);
    const atualizado = await this.findOne(id);
    void this.auditLogsService.log({
      tenantId: doc.tenantId,
      userId,
      action: `JURIDICO_${doc.tipo}_EDICAO`,
      resource: 'juridico_documentos',
      resourceId: id,
    });
    return atualizado;
  }

  async remove(id: string, userId?: string): Promise<void> {
    const doc = await this.findOne(id);
    await this.repo.delete(id);
    void this.auditLogsService.log({
      tenantId: doc.tenantId,
      userId,
      action: `JURIDICO_${doc.tipo}_EXCLUSAO`,
      resource: 'juridico_documentos',
      resourceId: id,
    });
  }
}
