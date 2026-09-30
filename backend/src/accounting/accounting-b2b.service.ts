import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { executarComoRede } from '../common/rls/rls-context';
import { createHash, randomBytes } from 'crypto';
import { AccountingInvite, AccountingInviteStatus } from './entities/accounting-invite.entity';
import { AccountingRequest, AccountingRequestPriority, AccountingRequestStatus } from './entities/accounting-request.entity';
import { AccountingPackage } from './entities/accounting-package.entity';
import { AccountingExport, AccountingExportStatus } from './entities/accounting-export.entity';
import { AccountingFirm } from './entities/accounting-firm.entity';
import { AccountingFirmTenant, AccountingFirmTenantStatus } from './entities/accounting-firm-tenant.entity';
import { AccountingUser, AccountingUserStatus } from './entities/accounting-user.entity';
import { AccountingUserGrant } from './entities/accounting-user-grant.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ControladoriaAggregationService, RegimeContabil } from '../controladoria/controladoria-aggregation.service';
import { AccountingPortalService, PortalContext } from './accounting-portal.service';
import { RequestingUser } from './accounting.service';
import { MASTER_ROLES } from '../roles/roles.enum';
import { renderExport } from './export-formats';
import { InviteNotificationProvider } from './invite-notification.provider';
import { ConfigService } from '@nestjs/config';

const digits = (s: string) => (s || '').replace(/\D/g, '');

// canonicaliza o JSON (chaves ordenadas em profundidade) — jsonb do Postgres NÃO
// preserva ordem de chaves, então o hash tem de ser estável a ida-e-volta ao banco.
function stable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === 'object') {
    return Object.keys(v as Record<string, unknown>).sort().reduce((o, k) => {
      o[k] = stable((v as Record<string, unknown>)[k]); return o;
    }, {} as Record<string, unknown>);
  }
  return v;
}
const sha256 = (v: unknown) => createHash('sha256').update(typeof v === 'string' ? v : JSON.stringify(stable(v))).digest('hex');

// GATE 7.2 — módulos B2B do Portal Contábil. Toda operação do escritório passa
// por AccountingPortalService.assertPortalAccess (cadeia firma→relação→grant→
// permissão, nunca confia no tenantId). Operações da franquia passam por
// assertFranquia (papel Matriz OU dono do próprio tenant).
@Injectable()
export class AccountingB2BService {
  constructor(
    @InjectRepository(AccountingInvite) private readonly inviteRepo: Repository<AccountingInvite>,
    @InjectRepository(AccountingRequest) private readonly requestRepo: Repository<AccountingRequest>,
    @InjectRepository(AccountingPackage) private readonly packageRepo: Repository<AccountingPackage>,
    @InjectRepository(AccountingExport) private readonly exportRepo: Repository<AccountingExport>,
    @InjectRepository(AccountingFirm) private readonly firmRepo: Repository<AccountingFirm>,
    @InjectRepository(AccountingFirmTenant) private readonly firmTenantRepo: Repository<AccountingFirmTenant>,
    @InjectRepository(AccountingUser) private readonly accUserRepo: Repository<AccountingUser>,
    @InjectRepository(AccountingUserGrant) private readonly grantRepo: Repository<AccountingUserGrant>,
    private readonly portal: AccountingPortalService,
    private readonly controladoria: ControladoriaAggregationService,
    private readonly audit: AuditLogsService,
    private readonly dataSource: DataSource,
    private readonly inviteNotifier: InviteNotificationProvider,
    private readonly config: ConfigService,
  ) {}

  private log(ctx: { tenantId: string; firmId?: string; accountingUserId?: string }, userId: string | undefined, action: string, resourceId?: string, extra?: Record<string, unknown>) {
    void this.audit.log({
      tenantId: ctx.tenantId, userId, action, resource: 'contabilidade_portal', resourceId,
      metadata: { escritorioId: ctx.firmId, accountingUserId: ctx.accountingUserId, ...(extra ?? {}) },
    });
  }

  // franquia: papel Matriz (qualquer tenant) OU papel de franquia travado no próprio
  private assertFranquia(requester: RequestingUser, tenantId: string): void {
    if (MASTER_ROLES.includes(requester.role)) return;
    if ((requester.tenantId ?? null) !== tenantId) {
      throw new ForbiddenException('Acesso negado a recurso de outra franquia');
    }
  }

  /* ─────────────────────────── CTB-P2 · CONVITES ─────────────────────────── */

  async criarConvite(
    requester: RequestingUser, tenantId: string,
    dto: { cnpj: string; emailConvidado: string; razaoSocial?: string; permissoes?: Record<string, Record<string, boolean>>; validadeDias?: number },
  ) {
    this.assertFranquia(requester, tenantId);
    const cnpj = digits(dto.cnpj);
    if (cnpj.length !== 14) throw new BadRequestException('CNPJ inválido (14 dígitos).');
    if (!dto.emailConvidado?.includes('@')) throw new BadRequestException('E-mail do convidado inválido.');

    // já existe relação ATIVA para esse CNPJ nessa franquia?
    const firmExistente = await this.firmRepo.createQueryBuilder('f')
      .where("regexp_replace(f.cnpj, '\\D', '', 'g') = :cnpj", { cnpj }).getOne();
    if (firmExistente) {
      const relAtiva = await this.firmTenantRepo.findOne({ where: { accountingFirmId: firmExistente.id, tenantId, status: AccountingFirmTenantStatus.ATIVO } });
      if (relAtiva) throw new BadRequestException('Este escritório já atende esta franquia.');
    }

    const tokenCru = randomBytes(24).toString('hex');
    const validade = Math.min(Math.max(Number(dto.validadeDias) || 14, 1), 90);
    const expiraEm = new Date(Date.now() + validade * 86400_000);

    try {
      const invite = await this.inviteRepo.save(this.inviteRepo.create({
        tenantId, cnpjNormalizado: cnpj, accountingFirmId: firmExistente?.id ?? null,
        emailConvidado: dto.emailConvidado.trim().toLowerCase(),
        razaoSocialSugerida: dto.razaoSocial ?? null,
        tokenHash: sha256(tokenCru), permissoes: dto.permissoes ?? {},
        status: AccountingInviteStatus.PENDENTE, expiraEm, criadoPorUserId: requester.sub ?? null,
      }));
      this.log({ tenantId }, requester.sub, 'CONTAB_PORTAL_INVITE_CREATE', invite.id, { cnpj, email: invite.emailConvidado });

      // R-4 — notifica o escritório (hoje: ConsoleInviteProvider; amanhã: SMTP/SES)
      const franq = await this.dataSource.query('SELECT name FROM tenants WHERE id = $1', [tenantId]);
      const baseUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:5173');
      void this.inviteNotifier.sendInvite({
        email: invite.emailConvidado, franquiaNome: franq?.[0]?.name ?? null, token: tokenCru,
        linkAceite: `${baseUrl}/portal-contabil/convite?token=${tokenCru}`, expiraEm: invite.expiraEm,
      }).catch(() => undefined);

      // o token cru só é devolvido AGORA (para a franquia repassar ao escritório)
      return { ...invite, tokenHash: undefined, token: tokenCru };
    } catch (e) {
      // colisão do índice parcial uq_acc_invite_pendente
      if ((e as { code?: string })?.code === '23505') {
        throw new BadRequestException('Já existe um convite pendente para este CNPJ nesta franquia.');
      }
      throw e;
    }
  }

  async listarConvites(requester: RequestingUser, tenantId: string) {
    this.assertFranquia(requester, tenantId);
    await this.expirarVencidos();
    const data = await this.inviteRepo.createQueryBuilder('i')
      .select(['i.id', 'i.cnpjNormalizado', 'i.emailConvidado', 'i.razaoSocialSugerida', 'i.status', 'i.expiraEm', 'i.aceitoEm', 'i.criadoEm'])
      .where('i.tenant_id = :tenantId', { tenantId }).orderBy('i.created_at', 'DESC').take(200).getMany();
    return { data };
  }

  async cancelarConvite(requester: RequestingUser, tenantId: string, id: string) {
    this.assertFranquia(requester, tenantId);
    const invite = await this.inviteRepo.findOne({ where: { id } });
    if (!invite || invite.tenantId !== tenantId) throw new NotFoundException('Convite não encontrado');
    if (invite.status !== AccountingInviteStatus.PENDENTE) throw new BadRequestException('Convite não está pendente.');
    invite.status = AccountingInviteStatus.CANCELADO;
    await this.inviteRepo.save(invite);
    this.log({ tenantId }, requester.sub, 'CONTAB_PORTAL_INVITE_CANCEL', id);
    return { success: true };
  }

  private async expirarVencidos(): Promise<void> {
    await this.inviteRepo.createQueryBuilder().update()
      .set({ status: AccountingInviteStatus.EXPIRADO })
      .where('status = :p AND expira_em < now()', { p: AccountingInviteStatus.PENDENTE }).execute();
  }

  // RLS Fase C — elevação DECLARADA: o convite é autorizado pelo TOKEN (hash
  // no banco), para uma franquia que o CONTADOR ainda não tem nos grants — é
  // exatamente o aceite que cria o grant. Preview e aceite leem/gravam o
  // convite, a firma, a relação e o grant em contexto de rede; a autorização
  // continua sendo token válido + PENDENTE + não expirado + login do CONTADOR.
  convitePorToken(token: string) {
    return executarComoRede('contabilidade:convite-por-token', () => this.previewConvite(token));
  }

  private async previewConvite(token: string) {
    if (!token || token.length < 20) throw new BadRequestException('Token inválido.');
    await this.expirarVencidos();
    const invite = await this.inviteRepo.findOne({ where: { tokenHash: sha256(token) } });
    if (!invite) throw new NotFoundException('Convite não encontrado');
    if (invite.status !== AccountingInviteStatus.PENDENTE) {
      throw new BadRequestException(`Convite ${invite.status.toLowerCase()}.`);
    }
    const tenant = await this.dataSource.query('SELECT name, city, state FROM tenants WHERE id = $1', [invite.tenantId]);
    return {
      id: invite.id, franquia: tenant?.[0]?.name ?? null, cidade: tenant?.[0]?.city ?? null,
      cnpj: invite.cnpjNormalizado, emailConvidado: invite.emailConvidado,
      permissoes: invite.permissoes, expiraEm: invite.expiraEm,
    };
  }

  // aceite — transacional. Cria/reusa firma por CNPJ, cria relação ATIVO, cria
  // accounting_user + grant para ESTE login. Um convite só é aceito 1x.
  aceitarConvite(
    user: RequestingUser, token: string,
    dados?: { razaoSocial?: string; nomeFantasia?: string; nome?: string },
  ) {
    return executarComoRede('contabilidade:convite-por-token', () => this.aceitar(user, token, dados));
  }

  private async aceitar(
    user: RequestingUser, token: string,
    dados?: { razaoSocial?: string; nomeFantasia?: string; nome?: string },
  ) {
    if (!user?.sub) throw new ForbiddenException('Sessão inválida');
    await this.expirarVencidos();

    return this.dataSource.transaction(async (m) => {
      // trava a linha do convite — dois aceites concorrentes serializam aqui
      const invite = await m.createQueryBuilder(AccountingInvite, 'i')
        .setLock('pessimistic_write').where('i.token_hash = :h', { h: sha256(token) }).getOne();
      if (!invite) throw new NotFoundException('Convite não encontrado');
      if (invite.status !== AccountingInviteStatus.PENDENTE) throw new BadRequestException('Convite já utilizado ou expirado.');
      if (invite.expiraEm < new Date()) { invite.status = AccountingInviteStatus.EXPIRADO; await m.save(invite); throw new BadRequestException('Convite expirado.'); }

      // firma canônica por CNPJ
      let firm = await m.createQueryBuilder(AccountingFirm, 'f')
        .where("regexp_replace(f.cnpj, '\\D', '', 'g') = :c", { c: invite.cnpjNormalizado }).getOne();
      if (!firm) {
        firm = await m.save(m.create(AccountingFirm, {
          tenantId: invite.tenantId, cnpj: invite.cnpjNormalizado,
          razaoSocial: dados?.razaoSocial ?? invite.razaoSocialSugerida ?? invite.emailConvidado,
          nomeFantasia: dados?.nomeFantasia ?? dados?.razaoSocial ?? invite.razaoSocialSugerida ?? 'Escritório Contábil',
          emailPrincipal: invite.emailConvidado, telefoneComercial: '', whatsapp: '',
          logradouro: '', numero: '', bairro: '', cidade: '', estado: '',
          responsavelNome: dados?.nome ?? '', responsavelCpf: '', responsavelCrc: '',
          responsavelTelefone: '', responsavelWhatsapp: '', responsavelEmail: invite.emailConvidado,
        } as Partial<AccountingFirm>));
      }

      // relação ATIVO (idempotente)
      let rel = await m.findOne(AccountingFirmTenant, { where: { accountingFirmId: firm.id, tenantId: invite.tenantId } });
      if (!rel) {
        rel = m.create(AccountingFirmTenant, {
          accountingFirmId: firm.id, tenantId: invite.tenantId, status: AccountingFirmTenantStatus.ATIVO,
          permissoes: invite.permissoes ?? {}, convidadoEm: invite.criadoEm, ativoEm: new Date(),
        });
      } else {
        rel.status = AccountingFirmTenantStatus.ATIVO; rel.ativoEm = new Date(); rel.revogadoEm = null;
        rel.permissoes = invite.permissoes ?? rel.permissoes ?? {};
      }
      await m.save(rel);

      // accounting_user (equipe) deste login, no escritório
      let accUser = await m.findOne(AccountingUser, { where: { userId: user.sub } });
      if (!accUser) {
        accUser = await m.save(m.create(AccountingUser, {
          tenantId: null, escritorioId: firm.id, userId: user.sub,
          nome: dados?.nome ?? invite.emailConvidado, email: invite.emailConvidado,
          cargo: 'CONTADOR', status: AccountingUserStatus.ATIVO,
        }));
      } else if (accUser.escritorioId !== firm.id) {
        throw new ForbiddenException('Este login já pertence a outro escritório contábil.');
      }

      // grant do usuário para a franquia
      const grant = await m.findOne(AccountingUserGrant, { where: { accountingUserId: accUser.id, tenantId: invite.tenantId } });
      if (!grant) {
        await m.save(m.create(AccountingUserGrant, { accountingUserId: accUser.id, tenantId: invite.tenantId, permissoes: invite.permissoes ?? {} }));
      }

      invite.status = AccountingInviteStatus.ACEITO;
      invite.aceitoEm = new Date(); invite.aceitoPorUserId = user.sub; invite.accountingFirmId = firm.id;
      await m.save(invite);

      void this.audit.log({
        tenantId: invite.tenantId, userId: user.sub, action: 'CONTAB_PORTAL_INVITE_ACCEPT',
        resource: 'contabilidade_portal', resourceId: invite.id,
        metadata: { escritorioId: firm.id, accountingUserId: accUser.id },
      });
      return { success: true, tenantId: invite.tenantId, firmId: firm.id };
    });
  }

  /* ────────────────────────── CTB-P3 · SOLICITAÇÕES ─────────────────────── */

  async criarSolicitacao(
    user: RequestingUser, tenantId: string,
    dto: { assunto: string; descricao: string; periodo?: string; prioridade?: string },
  ) {
    const ctx = await this.portal.assertPortalAccess(user, tenantId, { modulo: 'solicitacoes', acao: 'create' });
    if (!dto.assunto?.trim() || !dto.descricao?.trim()) throw new BadRequestException('Assunto e descrição são obrigatórios.');
    const prioridade = (Object.values(AccountingRequestPriority) as string[]).includes(dto.prioridade ?? '')
      ? (dto.prioridade as AccountingRequestPriority) : AccountingRequestPriority.NORMAL;
    const req = await this.requestRepo.save(this.requestRepo.create({
      tenantId, accountingFirmId: ctx.firmId, accountingUserId: ctx.accountingUserId,
      assunto: dto.assunto.trim().slice(0, 240), descricao: dto.descricao.trim().slice(0, 8000),
      periodo: dto.periodo ?? null, prioridade, status: AccountingRequestStatus.OPEN,
      historico: [{ em: new Date().toISOString(), autorTipo: 'CONTADOR', autorId: ctx.accountingUserId, texto: 'Solicitação criada', statusApos: 'OPEN' }],
    }));
    this.log(ctx, user.sub, 'CONTAB_PORTAL_REQUEST_CREATE', req.id);
    return req;
  }

  async minhasSolicitacoes(user: RequestingUser, tenantId: string, opts: { page?: number; limit?: number; status?: string } = {}) {
    const ctx = await this.portal.assertPortalAccess(user, tenantId, { modulo: 'solicitacoes', acao: 'view' });
    const limit = Math.min(Math.max(Number(opts.limit) || 50, 1), 200);
    const page = Math.max(Number(opts.page) || 1, 1);
    const qb = this.requestRepo.createQueryBuilder('r')
      .where('r.tenant_id = :tenantId AND r.accounting_firm_id = :f', { tenantId, f: ctx.firmId });
    if (opts.status) qb.andWhere('r.status = :s', { s: opts.status });
    const [data, total] = await qb.orderBy('r.created_at', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { data, meta: { total, page, limit } };
  }

  async obterSolicitacao(user: RequestingUser, tenantId: string, id: string) {
    const ctx = await this.portal.assertPortalAccess(user, tenantId, { modulo: 'solicitacoes', acao: 'view' });
    const req = await this.requestRepo.findOne({ where: { id } });
    if (!req || req.tenantId !== tenantId || req.accountingFirmId !== ctx.firmId) throw new NotFoundException('Solicitação não encontrada');
    return req;
  }

  async comentarSolicitacao(user: RequestingUser, tenantId: string, id: string, dto: { texto: string; concluir?: boolean }) {
    const ctx = await this.portal.assertPortalAccess(user, tenantId, { modulo: 'solicitacoes', acao: 'create' });
    const req = await this.requestRepo.findOne({ where: { id } });
    if (!req || req.tenantId !== tenantId || req.accountingFirmId !== ctx.firmId) throw new NotFoundException('Solicitação não encontrada');
    if ([AccountingRequestStatus.COMPLETED, AccountingRequestStatus.CANCELLED].includes(req.status)) {
      throw new BadRequestException('Solicitação encerrada.');
    }
    const novoStatus = dto.concluir ? AccountingRequestStatus.COMPLETED
      : req.status === AccountingRequestStatus.ANSWERED ? AccountingRequestStatus.IN_PROGRESS : req.status;
    req.historico = [...req.historico, { em: new Date().toISOString(), autorTipo: 'CONTADOR', autorId: ctx.accountingUserId, texto: (dto.texto ?? '').slice(0, 4000), statusApos: novoStatus }];
    req.status = novoStatus;
    if (dto.concluir) req.concluidoEm = new Date();
    await this.requestRepo.save(req);
    this.log(ctx, user.sub, 'CONTAB_PORTAL_REQUEST_UPDATE', id, { statusApos: novoStatus });
    return req;
  }

  async cancelarSolicitacao(user: RequestingUser, tenantId: string, id: string) {
    const ctx = await this.portal.assertPortalAccess(user, tenantId, { modulo: 'solicitacoes', acao: 'create' });
    const req = await this.requestRepo.findOne({ where: { id } });
    if (!req || req.tenantId !== tenantId || req.accountingFirmId !== ctx.firmId) throw new NotFoundException('Solicitação não encontrada');
    if (req.status === AccountingRequestStatus.COMPLETED) throw new BadRequestException('Solicitação já concluída.');
    req.status = AccountingRequestStatus.CANCELLED;
    req.historico = [...req.historico, { em: new Date().toISOString(), autorTipo: 'CONTADOR', autorId: ctx.accountingUserId, texto: 'Cancelada pelo escritório', statusApos: 'CANCELLED' }];
    await this.requestRepo.save(req);
    this.log(ctx, user.sub, 'CONTAB_PORTAL_REQUEST_CANCEL', id);
    return req;
  }

  // lado da franquia
  async solicitacoesDaFranquia(requester: RequestingUser, tenantId: string, opts: { status?: string; page?: number; limit?: number } = {}) {
    this.assertFranquia(requester, tenantId);
    const limit = Math.min(Math.max(Number(opts.limit) || 50, 1), 200);
    const page = Math.max(Number(opts.page) || 1, 1);
    const qb = this.requestRepo.createQueryBuilder('r').where('r.tenant_id = :tenantId', { tenantId });
    if (opts.status) qb.andWhere('r.status = :s', { s: opts.status });
    const [data, total] = await qb.orderBy('r.created_at', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { data, meta: { total, page, limit } };
  }

  async responderSolicitacao(requester: RequestingUser, tenantId: string, id: string, dto: { texto: string; status?: string }) {
    this.assertFranquia(requester, tenantId);
    const req = await this.requestRepo.findOne({ where: { id } });
    if (!req || req.tenantId !== tenantId) throw new NotFoundException('Solicitação não encontrada');
    if ([AccountingRequestStatus.COMPLETED, AccountingRequestStatus.CANCELLED].includes(req.status)) {
      throw new BadRequestException('Solicitação encerrada.');
    }
    const alvo = (Object.values(AccountingRequestStatus) as string[]).includes(dto.status ?? '')
      ? (dto.status as AccountingRequestStatus) : AccountingRequestStatus.ANSWERED;
    req.status = alvo;
    req.respondidoPorUserId = requester.sub ?? null;
    req.respondidoEm = new Date();
    req.historico = [...req.historico, { em: new Date().toISOString(), autorTipo: 'FRANQUIA', autorId: requester.sub ?? null, texto: (dto.texto ?? '').slice(0, 4000), statusApos: alvo }];
    await this.requestRepo.save(req);
    void this.audit.log({ tenantId, userId: requester.sub, action: 'CONTAB_PORTAL_REQUEST_ANSWER', resource: 'contabilidade_portal', resourceId: id, metadata: { statusApos: alvo } });
    return req;
  }

  /* ────────────────────── CTB-P3 · PACOTES CONTÁBEIS ────────────────────── */

  private async montarConteudoPacote(tenantId: string, ano: number, mes: number, regime: RegimeContabil): Promise<Record<string, unknown>> {
    // consome os serviços OFICIAIS — nenhuma fórmula nova
    const dre = await this.controladoria.dreTenant(tenantId, ano, mes, regime);
    const fluxo = await this.controladoria.fluxoCaixa({ role: 'MASTER_ADMIN', tenantId, sub: 'pkg' } as never, tenantId, ano, mes);
    const indic = await this.controladoria.indicadores({ role: 'MASTER_ADMIN', tenantId, sub: 'pkg' } as never, tenantId, ano, mes, regime);
    const periodo = await this.dataSource.query(
      'SELECT status, fechado_em FROM controladoria_periodos WHERE COALESCE(tenant_id, $2) = $1 AND ano = $3 AND mes = $4',
      [tenantId, '00000000-0000-0000-0000-000000000000', ano, mes],
    );
    return {
      geradoEm: new Date().toISOString(),
      periodo: `${String(ano)}-${String(mes).padStart(2, '0')}`, regime,
      statusPeriodo: periodo?.[0]?.status ?? 'ABERTO',
      dre, fluxoCaixa: fluxo, indicadores: indic,
    };
  }

  async gerarPacote(user: RequestingUser, tenantId: string, ano: number, mes: number, regime: RegimeContabil) {
    const ctx = await this.portal.assertPortalAccess(user, tenantId, { modulo: 'pacotes', acao: 'create' });
    const periodo = `${String(ano)}-${String(mes).padStart(2, '0')}`;
    const conteudo = await this.montarConteudoPacote(tenantId, ano, mes, regime);
    // hash determinístico sobre o conteúdo relevante (sem o timestamp de geração)
    const { geradoEm: _g, ...relevante } = conteudo as { geradoEm: string };
    const hash = sha256(relevante);

    return this.dataSource.transaction(async (m) => {
      const ultima = await m.createQueryBuilder(AccountingPackage, 'p')
        .setLock('pessimistic_write')
        .where('p.tenant_id = :t AND p.accounting_firm_id = :f AND p.periodo = :pr AND p.regime = :rg',
          { t: tenantId, f: ctx.firmId, pr: periodo, rg: regime })
        .orderBy('p.versao', 'DESC').getOne();

      if (ultima && ultima.conteudoHash === hash) {
        return { ...ultima, jaExistente: true }; // conteúdo idêntico → não cria v+1
      }
      const pkg = await m.save(m.create(AccountingPackage, {
        tenantId, accountingFirmId: ctx.firmId, accountingUserId: ctx.accountingUserId,
        periodo, regime, versao: (ultima?.versao ?? 0) + 1, conteudo, conteudoHash: hash,
      }));
      this.log(ctx, user.sub, 'CONTAB_PORTAL_PACKAGE_CREATE', pkg.id, { periodo, versao: pkg.versao });
      return pkg;
    });
  }

  async listarPacotes(user: RequestingUser, tenantId: string, periodo?: string) {
    const ctx = await this.portal.assertPortalAccess(user, tenantId, { modulo: 'pacotes', acao: 'view' });
    const qb = this.packageRepo.createQueryBuilder('p')
      .select(['p.id', 'p.periodo', 'p.regime', 'p.versao', 'p.conteudoHash', 'p.status', 'p.criadoEm'])
      .where('p.tenant_id = :t AND p.accounting_firm_id = :f', { t: tenantId, f: ctx.firmId });
    if (periodo) qb.andWhere('p.periodo = :pr', { pr: periodo });
    const data = await qb.orderBy('p.periodo', 'DESC').addOrderBy('p.versao', 'DESC').take(500).getMany();
    return { data };
  }

  async obterPacote(user: RequestingUser, tenantId: string, id: string) {
    const ctx = await this.portal.assertPortalAccess(user, tenantId, { modulo: 'pacotes', acao: 'view' });
    const pkg = await this.packageRepo.findOne({ where: { id } });
    if (!pkg || pkg.tenantId !== tenantId || pkg.accountingFirmId !== ctx.firmId) throw new NotFoundException('Pacote não encontrado');
    const { geradoEm: _g, ...relevante } = pkg.conteudo as { geradoEm?: string };
    const hashAtual = sha256(relevante);
    return { ...pkg, integro: hashAtual === pkg.conteudoHash };
  }

  /* ─────────────────────── CTB-P4 · EXPORTAÇÕES ─────────────────────────── */

  private async linhasExportacao(tenantId: string, modulo: string, filtros: Record<string, unknown>): Promise<Array<Record<string, unknown>>> {
    const ano = Number(filtros.ano), mes = Number(filtros.mes);
    const regime: RegimeContabil = filtros.regime === 'caixa' ? 'caixa' : 'competencia';
    if (Number.isInteger(ano) && Number.isInteger(mes)) {
      if (modulo === 'dre') {
        const dre = await this.controladoria.dreTenant(tenantId, ano, mes, regime);
        return (dre.linhas ?? []).map((l) => ({ conta: l.conta, grupo: l.grupo, valor: l.valor, origem: l.origem }));
      }
      if (modulo === 'indicadores') {
        const ind = await this.controladoria.indicadores({ role: 'MASTER_ADMIN', tenantId, sub: 'exp' } as never, tenantId, ano, mes, regime);
        return Object.entries(ind).map(([k, v]) => ({ indicador: k, valor: typeof v === 'object' ? JSON.stringify(v) : v }));
      }
    }
    if (modulo === 'movimentacoes') {
      return this.dataSource.query(
        `SELECT wt.created_at, wt.type, wt.amount, wt.status, wt.description
         FROM wallet_transactions wt WHERE wt.tenant_id = $1 ORDER BY wt.created_at DESC LIMIT 5000`, [tenantId]);
    }
    return [];
  }

  async criarExportacao(user: RequestingUser, tenantId: string, dto: { modulo: string; formato?: string; filtros?: Record<string, unknown> }) {
    const ctx = await this.portal.assertPortalAccess(user, tenantId, { modulo: 'exportacoes', acao: 'create' });
    const modulo = String(dto.modulo || '').trim();
    const formato = ['CSV', 'XLSX', 'PDF'].includes(String(dto.formato).toUpperCase()) ? String(dto.formato).toUpperCase() : 'CSV';
    if (!['dre', 'indicadores', 'movimentacoes'].includes(modulo)) throw new BadRequestException('Módulo de exportação não suportado.');
    const filtros = dto.filtros ?? {};
    const idem = sha256({ u: ctx.accountingUserId, t: tenantId, modulo, formato, filtros });

    // idempotência: mesma chave → devolve o registro existente
    const existente = await this.exportRepo.findOne({ where: { accountingUserId: ctx.accountingUserId, idempotencyKey: idem } });
    if (existente) return existente;

    let exp: AccountingExport;
    try {
      exp = await this.exportRepo.save(this.exportRepo.create({
        tenantId, accountingFirmId: ctx.firmId, accountingUserId: ctx.accountingUserId,
        modulo, formato, filtros, idempotencyKey: idem, status: AccountingExportStatus.PROCESSANDO,
      }));
    } catch (e) {
      if ((e as { code?: string })?.code === '23505') {
        return this.exportRepo.findOne({ where: { accountingUserId: ctx.accountingUserId, idempotencyKey: idem } }) as Promise<AccountingExport>;
      }
      throw e;
    }
    this.log(ctx, user.sub, 'CONTAB_PORTAL_EXPORT_CREATE', exp.id, { modulo, formato });

    // geração inline (datasets do Portal são pequenos; CSV/XLSX/PDF sem fila,
    // sem armazenamento externo — o arquivo vai como data URL, igual ao CSV).
    try {
      const rows = await this.linhasExportacao(tenantId, modulo, filtros);
      const titulo = `${modulo.toUpperCase()} ${filtros.ano ?? ''}-${String(filtros.mes ?? '').padStart(2, '0')}`.trim();
      const { mime, buffer } = renderExport(formato, rows, titulo);
      exp.linhas = rows.length;
      exp.conteudoHash = sha256(buffer.toString('base64'));
      exp.arquivo = `data:${mime};base64,${buffer.toString('base64')}`;
      exp.status = AccountingExportStatus.DISPONIVEL;
    } catch (err) {
      exp.status = AccountingExportStatus.ERRO;
      exp.erro = (err as Error).message?.slice(0, 500) ?? 'erro';
    }
    return this.exportRepo.save(exp);
  }

  async listarExportacoes(user: RequestingUser, tenantId: string) {
    const ctx = await this.portal.assertPortalAccess(user, tenantId, { modulo: 'exportacoes', acao: 'view' });
    const data = await this.exportRepo.createQueryBuilder('e')
      .select(['e.id', 'e.modulo', 'e.formato', 'e.status', 'e.linhas', 'e.conteudoHash', 'e.criadoEm'])
      .where('e.tenant_id = :t AND e.accounting_user_id = :u', { t: tenantId, u: ctx.accountingUserId })
      .orderBy('e.created_at', 'DESC').take(200).getMany();
    return { data };
  }

  async baixarExportacao(user: RequestingUser, tenantId: string, id: string) {
    const ctx = await this.portal.assertPortalAccess(user, tenantId, { modulo: 'exportacoes', acao: 'download' });
    const exp = await this.exportRepo.findOne({ where: { id } });
    if (!exp || exp.tenantId !== tenantId || exp.accountingUserId !== ctx.accountingUserId) throw new NotFoundException('Exportação não encontrada');
    if (exp.status !== AccountingExportStatus.DISPONIVEL) throw new BadRequestException(`Exportação ${exp.status.toLowerCase()}.`);
    this.log(ctx, user.sub, 'CONTAB_PORTAL_EXPORT_DOWNLOAD', id);
    const ext = exp.formato === 'XLSX' ? 'xls' : exp.formato === 'PDF' ? 'pdf' : 'csv';
    return { modulo: exp.modulo, formato: exp.formato, ext, arquivo: exp.arquivo, conteudoHash: exp.conteudoHash };
  }

  /* ─────────────────────────── PERÍODOS / AUDITORIA ─────────────────────── */

  async periodos(user: RequestingUser, tenantId: string) {
    await this.portal.assertPortalAccess(user, tenantId, { modulo: 'controladoria', acao: 'view' });
    const rows = await this.dataSource.query(
      `SELECT ano, mes, status, fechado_em FROM controladoria_periodos
       WHERE tenant_id = $1 ORDER BY ano DESC, mes DESC LIMIT 60`, [tenantId]);
    return { data: rows };
  }

  async auditoriaPortal(user: RequestingUser, tenantId: string, opts: { page?: number; limit?: number } = {}) {
    const ctx = await this.portal.assertPortalAccess(user, tenantId, { modulo: 'auditoria', acao: 'view' });
    const limit = Math.min(Math.max(Number(opts.limit) || 50, 1), 200);
    const page = Math.max(Number(opts.page) || 1, 1);
    // só as ações DESTE escritório nesta franquia
    const rows = await this.dataSource.query(
      `SELECT id, action, resource_id, created_at, metadata
       FROM audit_logs
       WHERE tenant_id = $1 AND resource = 'contabilidade_portal'
         AND metadata->>'escritorioId' = $2
       ORDER BY created_at DESC OFFSET $3 LIMIT $4`,
      [tenantId, ctx.firmId, (page - 1) * limit, limit]);
    return { data: rows, meta: { page, limit } };
  }
}
