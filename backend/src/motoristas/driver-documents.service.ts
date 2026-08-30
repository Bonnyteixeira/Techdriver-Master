import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DriverDocument, DriverDocumentStatus } from './entities/driver-document.entity';
import { Motorista, MotoristaSatus } from './entities/motorista.entity';
import { CreateDriverDocumentDto } from './dto/create-driver-document.dto';
import { SubmitOwnDriverDocumentDto } from './dto/submit-own-driver-document.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MotoristasService, RequestingUser } from './motoristas.service';
import { DriverDocumentTypesService } from './driver-document-types.service';
import { NotificationsService } from '../notifications/notifications.service';

// Item unificado da Central de Documentação (app mobile) — mescla o catálogo
// dinâmico de tipos (Painel Master, por tenant) com o envio mais recente do
// motorista para cada tipo. `status` fica NAO_ENVIADO quando o motorista
// nunca enviou nada para aquele tipo ainda — nunca fabricado como PENDENTE.
export interface MeuDocumentoView {
  tipoDocumentoId: string;
  nome: string;
  descricao: string | null;
  obrigatorio: boolean;
  permitirReenvio: boolean;
  controlarVencimento: boolean;
  documentoId: string | null;
  status: DriverDocumentStatus | 'NAO_ENVIADO';
  arquivoNome: string | null;
  enviadoEm: Date | null;
  decididoEm: Date | null;
  validade: Date | null;
  motivoReprovacao: string | null;
}

export interface DriverDocumentView extends DriverDocument {
  motoristaNome: string;
  tipoDocumentoNome: string;
}

@Injectable()
export class DriverDocumentsService {
  constructor(
    @InjectRepository(DriverDocument)
    private readonly repo: Repository<DriverDocument>,
    @InjectRepository(Motorista)
    private readonly motoristasRepository: Repository<Motorista>,
    private readonly auditLogsService: AuditLogsService,
    private readonly motoristasService: MotoristasService,
    private readonly documentTypesService: DriverDocumentTypesService,
    private readonly notificationsService: NotificationsService,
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

  async list(tenantId: string | null, status?: DriverDocumentStatus, motoristaId?: string): Promise<DriverDocumentView[]> {
    const where: Record<string, unknown> = {};
    if (tenantId) where.tenantId = tenantId;
    if (status) where.status = status;
    if (motoristaId) where.motoristaId = motoristaId;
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
  // Hardening M-14: recebe o requester e valida acesso ao tenant do motorista
  // (findOne com requester → 403) e que o tipo de documento pertence ao MESMO
  // tenant — antes, um TENANT_ADMIN da franquia A criava documento pra
  // motorista da franquia B.
  async create(dto: CreateDriverDocumentDto, requester: RequestingUser): Promise<DriverDocument> {
    const motorista = await this.motoristasService.findOne(dto.motoristaId, requester);
    const tipo = await this.documentTypesService.findOne(dto.tipoDocumentoId);
    if (tipo.tenantId !== motorista.tenantId) {
      throw new ForbiddenException('Tipo de documento não pertence à operação do motorista');
    }
    const doc = this.repo.create({ ...dto, tenantId: motorista.tenantId, status: DriverDocumentStatus.PENDENTE });
    const saved = await this.repo.save(doc);
    void this.auditLogsService.log({ tenantId: motorista.tenantId, userId: requester.sub, action: 'UPLOAD_DOCUMENTO', resource: 'motorista', resourceId: motorista.id, metadata: { descricao: `Documento enviado para análise (${motorista.name})`, documentoId: saved.id } });
    return saved;
  }

  // Hardening M-14: valida acesso ao tenant do motorista dono do documento
  // antes de aprovar/reprovar (o que também regride o status do cadastro).
  async decidir(id: string, status: 'APROVADO' | 'REPROVADO', motivoReprovacao: string | undefined, requester: RequestingUser): Promise<DriverDocument> {
    const doc = await this.findOne(id);
    await this.motoristasService.findOne(doc.motoristaId, requester); // 403 cross-tenant
    const userId = requester.sub;
    const tipo = await this.documentTypesService.findOne(doc.tipoDocumentoId);
    await this.repo.update(id, { status: status as DriverDocumentStatus, motivoReprovacao: motivoReprovacao ?? null });
    const atualizado = await this.findOne(id);
    const motorista = await this.motoristasService.findOne(doc.motoristaId);

    if (status === 'REPROVADO') {
      // Documento reprovado sinaliza pendência no cadastro — só regride o
      // status se o motorista ainda estiver em algum estágio de análise (não
      // mexe se já foi aprovado/bloqueado/etc. por outro motivo).
      if ([MotoristaSatus.PENDENTE, MotoristaSatus.EM_ANALISE, MotoristaSatus.AGUARDANDO_CORRECAO].includes(motorista.status)) {
        await this.motoristasRepository.update(motorista.id, { status: MotoristaSatus.DOCUMENTACAO_PENDENTE });
      }
      if (motorista.userId) {
        void this.notificationsService.create(motorista.userId, motorista.tenantId, `Documento reprovado: ${tipo.nome}`, motivoReprovacao || 'Reenvie o documento para darmos continuidade à análise.', undefined, id, 'driver_document');
      }
    } else if (motorista.userId) {
      void this.notificationsService.create(motorista.userId, motorista.tenantId, `Documento aprovado: ${tipo.nome}`, 'Documento aprovado com sucesso.', undefined, id, 'driver_document');
    }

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

  async solicitarReenvio(id: string, requester: RequestingUser): Promise<DriverDocument> {
    return this.decidir(id, 'REPROVADO', 'Reenvio solicitado — verifique a legibilidade do arquivo.', requester);
  }

  private async motoristaPorUserId(userId: string): Promise<Motorista> {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Usuário autenticado não corresponde a um motorista');
    return motorista;
  }

  // Central de Documentação — GET /motoristas/documentos/minhas. Sempre um
  // item por tipo ativo do tenant (nunca some um tipo obrigatório só porque
  // o motorista ainda não enviou nada) — `arquivoBase64` fica de fora de
  // propósito (pode chegar a 10MB por documento; ver getMeuArquivo).
  async listMinhas(userId: string): Promise<MeuDocumentoView[]> {
    const motorista = await this.motoristaPorUserId(userId);
    const tipos = (await this.documentTypesService.list(motorista.tenantId)).filter((t) => t.ativo);
    const docs = await this.repo.find({ where: { motoristaId: motorista.id }, order: { createdAt: 'DESC' } });

    const maisRecentePorTipo = new Map<string, DriverDocument>();
    for (const d of docs) if (!maisRecentePorTipo.has(d.tipoDocumentoId)) maisRecentePorTipo.set(d.tipoDocumentoId, d);

    return tipos.map((tipo) => {
      const doc = maisRecentePorTipo.get(tipo.id);
      return {
        tipoDocumentoId: tipo.id,
        nome: tipo.nome,
        descricao: tipo.descricao ?? null,
        obrigatorio: tipo.obrigatorio,
        permitirReenvio: tipo.permitirReenvio,
        controlarVencimento: tipo.controlarVencimento,
        documentoId: doc?.id ?? null,
        status: doc?.status ?? 'NAO_ENVIADO',
        arquivoNome: doc?.arquivoNome ?? null,
        enviadoEm: doc?.createdAt ?? null,
        decididoEm: doc && doc.status !== DriverDocumentStatus.PENDENTE ? doc.updatedAt : null,
        validade: doc?.validade ?? null,
        motivoReprovacao: doc?.motivoReprovacao ?? null,
      };
    });
  }

  // Envio/reenvio pelo próprio motorista — motoristaId nunca vem do corpo
  // (SubmitOwnDriverDocumentDto não tem esse campo), sempre resolvido pelo
  // JWT. BR-VEH-007: o tipo precisa pertencer ao MESMO tenant do motorista —
  // documentos obrigatórios variam por franquia.
  async enviarMeu(userId: string, dto: SubmitOwnDriverDocumentDto): Promise<DriverDocument> {
    const motorista = await this.motoristaPorUserId(userId);
    const tipo = await this.documentTypesService.findOne(dto.tipoDocumentoId);
    if (tipo.tenantId !== motorista.tenantId) throw new ForbiddenException('Tipo de documento não pertence à sua operação');
    if (!tipo.ativo) throw new BadRequestException('Este tipo de documento não está mais em uso nesta operação');

    const existente = await this.repo.findOne({ where: { motoristaId: motorista.id, tipoDocumentoId: dto.tipoDocumentoId }, order: { createdAt: 'DESC' } });
    if (existente && !tipo.permitirReenvio) {
      throw new BadRequestException('Este documento não pode ser reenviado — fale com sua franquia se precisar corrigi-lo.');
    }

    const doc = this.repo.create({
      tenantId: motorista.tenantId,
      motoristaId: motorista.id,
      tipoDocumentoId: dto.tipoDocumentoId,
      arquivoBase64: dto.arquivoBase64,
      arquivoNome: dto.arquivoNome,
      validade: dto.validade ? new Date(dto.validade) : null,
      status: DriverDocumentStatus.PENDENTE,
    });
    const saved = await this.repo.save(doc);
    void this.auditLogsService.log({
      tenantId: motorista.tenantId, userId, action: 'UPLOAD_DOCUMENTO', resource: 'motorista', resourceId: motorista.id,
      metadata: { descricao: `${motorista.name} enviou ${tipo.nome}`, documentoId: saved.id },
    });
    return saved;
  }

  // Conteúdo (base64) de um documento do próprio motorista — separado de
  // listMinhas pra não trafegar todos os arquivos (até 10MB cada) numa
  // listagem; só busca quando o motorista efetivamente abre um item.
  async getMeuArquivo(userId: string, documentoId: string): Promise<{ arquivoBase64: string | null; arquivoNome: string | null }> {
    const motorista = await this.motoristaPorUserId(userId);
    const doc = await this.findOne(documentoId);
    if (doc.motoristaId !== motorista.id) throw new ForbiddenException('Este documento não pertence a você');
    return { arquivoBase64: doc.arquivoBase64, arquivoNome: doc.arquivoNome };
  }
}
