import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { LegalTerm, PublicoTermo } from './entities/legal-term.entity';
import { ConsentRecord } from '../lgpd/entities/consent-record.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

export interface TermoVigenteDto {
  documentType: string;
  versao: string;
  titulo: string;
  conteudo: string;
  obrigatorio: boolean;
  publicadoEm: Date;
}

export interface AceiteTermo {
  documentType: string;
  versao: string;
}

export function publicoDoPapel(role: string): PublicoTermo | null {
  if (role === Role.PASSENGER) return PublicoTermo.PASSAGEIRO;
  if (role === Role.DRIVER) return PublicoTermo.MOTORISTA;
  return null;
}

// RN-040 — termos versionados servidos pelo backend; novo aceite a cada
// versão; consentimento gravado em todos os cadastros.
@Injectable()
export class LegalTermsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  // Vigente de cada documento = a versão publicada mais recente.
  async vigentes(publico: PublicoTermo, manager?: EntityManager): Promise<TermoVigenteDto[]> {
    const repo = (manager ?? this.dataSource.manager).getRepository(LegalTerm);
    const linhas = await repo
      .createQueryBuilder('t')
      .distinctOn(['t.document_type'])
      .where('t.publico = :publico', { publico })
      .andWhere('t.publicado_em <= now()')
      .orderBy('t.document_type', 'ASC')
      .addOrderBy('t.publicado_em', 'DESC')
      .getMany();
    return linhas.map((t) => ({
      documentType: t.documentType, versao: t.versao, titulo: t.titulo, conteudo: t.conteudo,
      obrigatorio: t.obrigatorio, publicadoEm: t.publicadoEm,
    }));
  }

  // Confere que o cliente aceitou EXATAMENTE as versões vigentes de todos os
  // documentos obrigatórios. Versão defasada (o texto mudou enquanto o
  // usuário estava na tela) → 409 TERMS_VERSION_OUTDATED; o app recarrega.
  async validarAceites(publico: PublicoTermo, aceites: AceiteTermo[] | undefined, manager?: EntityManager): Promise<TermoVigenteDto[]> {
    const vigentes = await this.vigentes(publico, manager);
    const enviados = new Map((aceites ?? []).map((a) => [a.documentType, a.versao]));
    const faltando = vigentes.filter((v) => v.obrigatorio && !enviados.has(v.documentType));
    if (faltando.length > 0) {
      throw new BadRequestException(`É necessário aceitar: ${faltando.map((f) => f.titulo).join(', ')}`);
    }
    const defasados = vigentes.filter((v) => enviados.has(v.documentType) && enviados.get(v.documentType) !== v.versao);
    if (defasados.length > 0) {
      throw new ConflictException({
        code: 'TERMS_VERSION_OUTDATED',
        message: 'Os termos foram atualizados. Leia a nova versão e aceite novamente.',
        documentos: defasados.map((d) => ({ documentType: d.documentType, versaoVigente: d.versao })),
      });
    }
    // Só os documentos que existem e foram aceitos são gravados.
    return vigentes.filter((v) => enviados.has(v.documentType));
  }

  async registrarAceites(
    manager: EntityManager,
    params: { userId: string; tenantId: string | null; ip?: string | null; termos: Array<{ documentType: string; versao: string }> },
  ): Promise<void> {
    if (params.termos.length === 0) return;
    const repo = manager.getRepository(ConsentRecord);
    const agora = new Date();
    await repo.save(params.termos.map((t) => repo.create({
      userId: params.userId, tenantId: params.tenantId ?? undefined, documentType: t.documentType,
      termVersion: t.versao, ip: params.ip ?? undefined, consentedAt: agora,
    })));
  }

  // Documentos vigentes que o usuário ainda não aceitou NESTA versão.
  async pendentes(userId: string, publico: PublicoTermo): Promise<TermoVigenteDto[]> {
    const vigentes = await this.vigentes(publico);
    if (vigentes.length === 0) return [];
    const aceitos: Array<{ document_type: string; term_version: string }> = await this.dataSource.query(
      `SELECT DISTINCT document_type, term_version FROM consent_records WHERE user_id = $1`,
      [userId],
    );
    const chave = new Set(aceitos.map((a) => `${a.document_type}@${a.term_version}`));
    return vigentes.filter((v) => v.obrigatorio && !chave.has(`${v.documentType}@${v.versao}`));
  }

  async aceitar(user: { sub: string; role: string; tenantId?: string | null }, aceites: AceiteTermo[], ip?: string): Promise<{ pendentes: TermoVigenteDto[] }> {
    const publico = publicoDoPapel(user.role);
    if (!publico) throw new BadRequestException('Termos de aplicativo só se aplicam a passageiro ou motorista');
    const vigentes = await this.vigentes(publico);
    const porDoc = new Map(vigentes.map((v) => [v.documentType, v]));
    const invalidos = aceites.filter((a) => !porDoc.has(a.documentType));
    if (invalidos.length > 0) throw new BadRequestException('Documento inexistente para este perfil');
    const defasados = aceites.filter((a) => porDoc.get(a.documentType)!.versao !== a.versao);
    if (defasados.length > 0) {
      throw new ConflictException({
        code: 'TERMS_VERSION_OUTDATED',
        message: 'Os termos foram atualizados. Leia a nova versão e aceite novamente.',
        documentos: defasados.map((d) => ({ documentType: d.documentType, versaoVigente: porDoc.get(d.documentType)!.versao })),
      });
    }
    await this.dataSource.transaction((manager) => this.registrarAceites(manager, {
      userId: user.sub, tenantId: user.tenantId ?? null, ip, termos: aceites,
    }));
    void this.auditLogsService.log({
      tenantId: user.tenantId ?? undefined, userId: user.sub, action: 'CONSENT_RECORDED', resource: 'consent_records', resourceId: user.sub, ip,
      metadata: { origem: 'reaceite_termos', documentos: aceites },
    });
    return { pendentes: await this.pendentes(user.sub, publico) };
  }

  // Matriz publica uma nova versão (o próximo login/abertura do app pede
  // novo aceite a todos do público). Versão é imutável depois de publicada.
  async publicar(
    dto: { publico: PublicoTermo; documentType: string; versao: string; titulo: string; conteudo: string; obrigatorio?: boolean },
    requesterId: string,
  ): Promise<LegalTerm> {
    const repo = this.dataSource.getRepository(LegalTerm);
    if (await repo.findOne({ where: { publico: dto.publico, documentType: dto.documentType, versao: dto.versao } })) {
      throw new ConflictException('Esta versão já foi publicada — use um número de versão novo');
    }
    const salvo = await repo.save(repo.create({
      publico: dto.publico, documentType: dto.documentType, versao: dto.versao, titulo: dto.titulo,
      conteudo: dto.conteudo, obrigatorio: dto.obrigatorio ?? true, publicadoEm: new Date(), publicadoPor: requesterId,
    }));
    void this.auditLogsService.log({
      userId: requesterId, action: 'LEGAL_TERM_PUBLISHED', resource: 'legal_terms', resourceId: salvo.id,
      metadata: { publico: dto.publico, documentType: dto.documentType, versao: dto.versao },
    });
    return salvo;
  }

  async historico(publico?: PublicoTermo): Promise<LegalTerm[]> {
    return this.dataSource.getRepository(LegalTerm).find({
      where: publico ? { publico } : {},
      order: { publico: 'ASC', documentType: 'ASC', publicadoEm: 'DESC' },
    });
  }
}
