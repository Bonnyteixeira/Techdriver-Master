import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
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

// Painel (detalhes do motorista) — um item por tipo de documento do tenant do
// motorista, com o envio mais recente e os anteriores. Sem o conteúdo do
// arquivo (até 10MB cada): ele é buscado só ao abrir (GET :id/arquivo).
export interface EnvioDocumentoResumo {
  documentoId: string;
  status: DriverDocumentStatus;
  arquivoNome: string | null;
  /** false = o registro existe mas o arquivo não foi guardado (envio antigo/incompleto). */
  temArquivo: boolean;
  enviadoEm: Date;
  decididoEm: Date | null;
  validade: Date | null;
  motivoReprovacao: string | null;
}

export interface SituacaoDocumentoMotorista {
  tipoDocumentoId: string;
  nome: string;
  descricao: string | null;
  obrigatorio: boolean;
  exigirFrenteVerso: boolean;
  controlarVencimento: boolean;
  /** false = tipo desativado pela operação depois do envio (mostrado em "outros documentos"). */
  ativo: boolean;
  atual: EnvioDocumentoResumo | null;
  anteriores: EnvioDocumentoResumo[];
}

export interface ArquivoDocumento {
  buffer: Buffer;
  mime: string;
  nome: string;
}

const MIME_POR_ASSINATURA: { mime: string; teste: (b: Buffer) => boolean }[] = [
  { mime: 'application/pdf', teste: (b) => b.subarray(0, 4).toString('ascii') === '%PDF' },
  { mime: 'image/jpeg', teste: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', teste: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { mime: 'image/webp', teste: (b) => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP' },
];

/**
 * Decodifica o arquivo guardado (data URL ou base64 puro). O tipo servido vem
 * dos BYTES, nunca do prefixo declarado — um arquivo que não seja PDF/imagem
 * vai como octet-stream (só download), nunca renderizado pelo navegador.
 */
export function decodificarArquivoDocumento(conteudo: string, nome: string | null): ArquivoDocumento {
  const base64 = conteudo.startsWith('data:') ? (/^data:[^,]*,(.*)$/s.exec(conteudo)?.[1] ?? '') : conteudo;
  const buffer = Buffer.from(base64, 'base64');
  const mime = MIME_POR_ASSINATURA.find((a) => a.teste(buffer))?.mime ?? 'application/octet-stream';
  const ext = mime === 'application/pdf' ? 'pdf' : mime.startsWith('image/') ? mime.split('/')[1].replace('jpeg', 'jpg') : 'bin';
  const base = (nome ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 150);
  return { buffer, mime, nome: base || `documento.${ext}` };
}

// RN-071 — marcos de aviso de vencimento (dias antes da validade; 0 = vencido).
export const MARCOS_VENCIMENTO = [30, 7, 1, 0] as const;

/** Marco em que o documento está hoje (null = ainda falta mais de 30 dias). */
export function marcoDeVencimento(validade: Date | string, hoje: Date): number | null {
  const v = typeof validade === 'string' ? new Date(`${validade.slice(0, 10)}T00:00:00Z`) : new Date(Date.UTC(validade.getUTCFullYear(), validade.getUTCMonth(), validade.getUTCDate()));
  const h = Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate());
  const dias = Math.round((v.getTime() - h) / 86_400_000);
  if (dias > 30) return null;
  if (dias <= 0) return 0;
  return dias <= 1 ? 1 : dias <= 7 ? 7 : 30;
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

  /**
   * Situação documental de UM motorista para o painel: todos os tipos ativos do
   * tenant dele (mesmo os nunca enviados — `atual: null`), na ordem do
   * catálogo, mais os documentos de tipos já desativados. Isolamento de tenant
   * pelo findOne(id, requester) — franquia só vê os próprios motoristas.
   */
  async situacaoDoMotorista(motoristaId: string, requester: RequestingUser): Promise<SituacaoDocumentoMotorista[]> {
    const motorista = await this.motoristasService.findOne(motoristaId, requester);
    const tipos = await this.documentTypesService.list(motorista.tenantId);
    const docs = await this.repo.createQueryBuilder('d')
      .select(['d.id', 'd.tipoDocumentoId', 'd.status', 'd.arquivoNome', 'd.motivoReprovacao', 'd.validade', 'd.createdAt', 'd.updatedAt'])
      .addSelect('d.arquivo_base64 IS NOT NULL AND length(d.arquivo_base64) > 0', 'tem_arquivo')
      .where('d.motorista_id = :motoristaId', { motoristaId })
      .orderBy('d.created_at', 'DESC')
      .getRawAndEntities();

    const temArquivo = new Map(docs.raw.map((r: Record<string, unknown>) => [r.d_id as string, r.tem_arquivo === true || r.tem_arquivo === 't']));
    const porTipo = new Map<string, EnvioDocumentoResumo[]>();
    for (const d of docs.entities) {
      const lista = porTipo.get(d.tipoDocumentoId) ?? [];
      lista.push({
        documentoId: d.id,
        status: d.status,
        arquivoNome: d.arquivoNome,
        temArquivo: temArquivo.get(d.id) ?? false,
        enviadoEm: d.createdAt,
        decididoEm: d.status !== DriverDocumentStatus.PENDENTE ? d.updatedAt : null,
        validade: d.validade,
        motivoReprovacao: d.motivoReprovacao,
      });
      porTipo.set(d.tipoDocumentoId, lista);
    }

    const item = (t: { id: string; nome: string; descricao?: string | null; obrigatorio: boolean; exigirFrenteVerso: boolean; controlarVencimento: boolean; ativo: boolean }): SituacaoDocumentoMotorista => {
      const envios = porTipo.get(t.id) ?? [];
      return {
        tipoDocumentoId: t.id, nome: t.nome, descricao: t.descricao ?? null,
        obrigatorio: t.obrigatorio, exigirFrenteVerso: t.exigirFrenteVerso, controlarVencimento: t.controlarVencimento, ativo: t.ativo,
        atual: envios[0] ?? null, anteriores: envios.slice(1),
      };
    };
    // Ativos sempre aparecem; desativados só se o motorista enviou algo para eles.
    return [
      ...tipos.filter((t) => t.ativo).map(item),
      ...tipos.filter((t) => !t.ativo && porTipo.has(t.id)).map(item),
    ];
  }

  /** Conteúdo de um documento para visualização no painel — só depois de conferir o acesso ao motorista dono. */
  async arquivoParaPainel(documentoId: string, requester: RequestingUser): Promise<ArquivoDocumento> {
    const doc = await this.findOne(documentoId);
    const motorista = await this.motoristasService.findOne(doc.motoristaId, requester); // 403 cross-tenant
    if (!doc.arquivoBase64) throw new NotFoundException('Este documento não tem arquivo armazenado.');
    void this.auditLogsService.log({
      tenantId: doc.tenantId, userId: requester.sub, action: 'VISUALIZACAO_DOCUMENTO', resource: 'motorista', resourceId: doc.motoristaId,
      metadata: { descricao: `Documento visualizado (${motorista.name})`, documentoId },
    });
    return decodificarArquivoDocumento(doc.arquivoBase64, doc.arquivoNome);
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

    // PUSH-06 (RN-070): aprovado/reprovado vai por push, não só in-app.
    if (status === 'REPROVADO') {
      // Documento reprovado sinaliza pendência no cadastro — só regride o
      // status se o motorista ainda estiver em algum estágio de análise (não
      // mexe se já foi aprovado/bloqueado/etc. por outro motivo).
      if ([MotoristaSatus.PENDENTE, MotoristaSatus.EM_ANALISE, MotoristaSatus.AGUARDANDO_CORRECAO].includes(motorista.status)) {
        await this.motoristasRepository.update(motorista.id, { status: MotoristaSatus.DOCUMENTACAO_PENDENTE });
      }
      if (motorista.userId) {
        void this.notificationsService.notifyWithPush(motorista.userId, motorista.tenantId, `Documento reprovado: ${tipo.nome}`, motivoReprovacao || 'Reenvie o documento para darmos continuidade à análise.', id, 'driver_document').catch(() => undefined);
      }
    } else if (motorista.userId) {
      void this.notificationsService.notifyWithPush(motorista.userId, motorista.tenantId, `Documento aprovado: ${tipo.nome}`, 'Documento aprovado com sucesso.', id, 'driver_document').catch(() => undefined);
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
    // RN-071: reenvio reabre a análise — o cadastro parado por documento
    // (reprovado ou vencido) volta para EM_ANALISE em vez de ficar travado.
    await this.motoristasRepository.update(
      { id: motorista.id, status: In([MotoristaSatus.DOCUMENTACAO_PENDENTE, MotoristaSatus.AGUARDANDO_CORRECAO]) },
      { status: MotoristaSatus.EM_ANALISE },
    );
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

  // RN-071 — job diário de vencimento (DocumentoVencimentoWorkerService).
  // Considera só o envio mais recente APROVADO de cada (motorista, tipo) com
  // validade. Em cada marco (30, 7, 1 dia e vencido) o motorista recebe UM
  // push; no vencimento de documento obrigatório o motorista ATIVO sai de
  // operação (DOCUMENTACAO_PENDENTE + OFFLINE). Reenviar reabre a análise
  // (enviarMeu). Idempotente: o marco avisado fica no documento.
  async processarVencimentos(hoje = new Date(), limite = 500): Promise<{ avisados: number; suspensos: number }> {
    const rows: Array<{ id: string; motorista_id: string; tipo_documento_id: string; validade: string; aviso_vencimento_dias: number | null }> = await this.repo.query(
      `SELECT * FROM (
         SELECT DISTINCT ON (d.motorista_id, d.tipo_documento_id) d.id, d.motorista_id, d.tipo_documento_id, d.status, d.validade::text AS validade, d.aviso_vencimento_dias
           FROM driver_documents d
          ORDER BY d.motorista_id, d.tipo_documento_id, d.created_at DESC
       ) ult
       WHERE ult.status = 'APROVADO' AND ult.validade IS NOT NULL
         AND ult.validade::date <= ($1::date + 30)
         -- só quem ainda não recebeu o aviso do marco atual (sem isso, os já
         -- avisados ocupariam o LIMIT e travariam a fila)
         AND (ult.aviso_vencimento_dias IS NULL OR ult.aviso_vencimento_dias > CASE
               WHEN ult.validade::date <= $1::date THEN 0
               WHEN ult.validade::date <= $1::date + 1 THEN 1
               WHEN ult.validade::date <= $1::date + 7 THEN 7
               ELSE 30 END)
       ORDER BY ult.validade::date
       LIMIT $2`,
      [hoje.toISOString().slice(0, 10), limite],
    );
    let avisados = 0;
    let suspensos = 0;
    for (const r of rows) {
      const marco = marcoDeVencimento(r.validade, hoje);
      if (marco == null || (r.aviso_vencimento_dias != null && r.aviso_vencimento_dias <= marco)) continue;
      // Marca primeiro (condicional): duas réplicas não avisam duas vezes.
      const claim = await this.repo.update(
        { id: r.id, avisoVencimentoDias: r.aviso_vencimento_dias == null ? IsNull() : r.aviso_vencimento_dias },
        { avisoVencimentoDias: marco },
      );
      if (!claim.affected) continue;
      const motorista = await this.motoristasRepository.findOne({ where: { id: r.motorista_id } });
      if (!motorista) continue;
      const tipo = await this.documentTypesService.findOne(r.tipo_documento_id).catch(() => null);
      const nome = tipo?.nome ?? 'Documento';
      const validadeBr = r.validade.slice(0, 10).split('-').reverse().join('/');
      if (marco === 0 && tipo?.obrigatorio) {
        if (await this.motoristasService.suspenderPorDocumentoVencido(motorista, `Documento vencido: ${nome}`)) suspensos++;
      }
      if (motorista.userId) {
        const titulo = marco === 0 ? `Documento vencido: ${nome}` : `${nome} vence em ${marco === 1 ? '1 dia' : `${marco} dias`}`;
        const corpo = marco === 0
          ? `Seu documento venceu em ${validadeBr}.${tipo?.obrigatorio ? ' Envie o novo para voltar a receber corridas.' : ' Envie o documento atualizado.'}`
          : `Validade em ${validadeBr}. Envie o documento atualizado antes do vencimento para não ficar sem receber corridas.`;
        void this.notificationsService.notifyWithPush(motorista.userId, motorista.tenantId, titulo, corpo, r.id, 'driver_document').catch(() => undefined);
      }
      avisados++;
    }
    return { avisados, suspensos };
  }
}
