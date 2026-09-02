import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AccountingUser, AccountingUserStatus } from './entities/accounting-user.entity';
import { AccountingFirm, AccountingFirmStatus } from './entities/accounting-firm.entity';
import { AccountingFirmTenant, AccountingFirmTenantStatus } from './entities/accounting-firm-tenant.entity';
import { AccountingUserGrant } from './entities/accounting-user-grant.entity';
import { AccountingDocument } from './entities/accounting-document.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ControladoriaAggregationService, RegimeContabil } from '../controladoria/controladoria-aggregation.service';
import { RequestingUser } from './accounting.service';

// GATE 7.1 — contexto resolvido de UMA request do Portal Contábil:
//   quem (usuário do escritório) · qual escritório · qual franquia · o que pode.
export interface PortalContext {
  accountingUserId: string;
  firmId: string;
  tenantId: string;
  /** interseção: relação (accounting_firm_tenants) ∩ grant do usuário */
  permissoes: Record<string, Record<string, boolean>>;
}

@Injectable()
export class AccountingPortalService {
  constructor(
    @InjectRepository(AccountingUser) private readonly accUserRepo: Repository<AccountingUser>,
    @InjectRepository(AccountingFirm) private readonly firmRepo: Repository<AccountingFirm>,
    @InjectRepository(AccountingFirmTenant) private readonly firmTenantRepo: Repository<AccountingFirmTenant>,
    @InjectRepository(AccountingUserGrant) private readonly grantRepo: Repository<AccountingUserGrant>,
    @InjectRepository(AccountingDocument) private readonly docRepo: Repository<AccountingDocument>,
    @InjectRepository(Tenant) private readonly tenantRepo: Repository<Tenant>,
    private readonly auditLogsService: AuditLogsService,
    private readonly controladoria: ControladoriaAggregationService,
  ) {}

  // ── o coração da segurança do Gate 7.1 ──────────────────────────────────
  // NUNCA confia no tenantId enviado. Valida a cadeia inteira:
  //   login → usuário do escritório ATIVO → escritório ATIVO
  //   → relação (escritório ↔ franquia) ATIVA → grant do usuário para a franquia
  //   → (opcional) permissão específica (modulo.acao)
  async assertPortalAccess(
    user: RequestingUser,
    tenantId: string,
    perm?: { modulo: string; acao: string },
  ): Promise<PortalContext> {
    if (!user?.sub) throw new ForbiddenException('Sessão inválida');

    const accUser = await this.accUserRepo.findOne({ where: { userId: user.sub } });
    if (!accUser || accUser.status !== AccountingUserStatus.ATIVO) {
      throw new ForbiddenException('Usuário de escritório contábil inativo ou não encontrado.');
    }

    const firm = await this.firmRepo.findOne({ where: { id: accUser.escritorioId } });
    if (!firm || firm.status === AccountingFirmStatus.REVOGADO || firm.status === AccountingFirmStatus.INATIVO) {
      throw new ForbiddenException('Escritório contábil inativo.');
    }

    const rel = await this.firmTenantRepo.findOne({ where: { accountingFirmId: firm.id, tenantId } });
    if (!rel || rel.status !== AccountingFirmTenantStatus.ATIVO) {
      // 403 genérico — não revela se a relação existe/está suspensa/revogada
      throw new ForbiddenException('Sem autorização vigente para esta franquia.');
    }

    const grant = await this.grantRepo.findOne({ where: { accountingUserId: accUser.id, tenantId } });
    if (!grant) {
      throw new ForbiddenException('Seu usuário não tem acesso liberado a esta franquia.');
    }

    // permissão efetiva = interseção (relação AND grant), por módulo/ação
    const permissoes = this.intersecao(rel.permissoes ?? {}, grant.permissoes ?? {});
    if (perm) {
      const liberado = permissoes[perm.modulo]?.[perm.acao] === true;
      // fallback: se nenhuma das duas árvores tem qualquer permissão configurada
      // (setup incompleto), NÃO libera — Portal é fail-closed.
      if (!liberado) {
        throw new ForbiddenException(`Sem permissão "${perm.modulo}.${perm.acao}" nesta franquia.`);
      }
    }
    return { accountingUserId: accUser.id, firmId: firm.id, tenantId, permissoes };
  }

  private intersecao(
    a: Record<string, Record<string, boolean>>,
    b: Record<string, Record<string, boolean>>,
  ): Record<string, Record<string, boolean>> {
    const out: Record<string, Record<string, boolean>> = {};
    for (const modulo of Object.keys(a)) {
      if (!b[modulo]) continue;
      out[modulo] = {};
      for (const acao of Object.keys(a[modulo])) {
        out[modulo][acao] = a[modulo][acao] === true && b[modulo]?.[acao] === true;
      }
    }
    return out;
  }

  // ── "Minhas Franquias" ─────────────────────────────────────────────────
  async minhasFranquias(user: RequestingUser, opts: { page?: number; limit?: number; q?: string } = {}) {
    if (!user?.sub) throw new ForbiddenException('Sessão inválida');
    const accUser = await this.accUserRepo.findOne({ where: { userId: user.sub } });
    if (!accUser || accUser.status !== AccountingUserStatus.ATIVO) {
      throw new ForbiddenException('Usuário de escritório contábil inativo.');
    }
    const limit = Math.min(Math.max(Number(opts.limit) || 50, 1), 200);
    const page = Math.max(Number(opts.page) || 1, 1);

    // franquias onde a relação está ATIVA E o usuário tem grant
    const qb = this.firmTenantRepo.createQueryBuilder('rel')
      .innerJoin(AccountingUserGrant, 'g', 'g.tenant_id = rel.tenant_id AND g.accounting_user_id = :accUserId', { accUserId: accUser.id })
      .innerJoin(Tenant, 't', 't.id = rel.tenant_id')
      .where('rel.accounting_firm_id = :firmId', { firmId: accUser.escritorioId })
      .andWhere('rel.status = :st', { st: AccountingFirmTenantStatus.ATIVO })
      .select(['rel.tenant_id AS "tenantId"', 't.name AS nome', 't.city AS cidade', 't.state AS estado', 'rel.permissoes AS "permissoesRelacao"', 'g.permissoes AS "permissoesUsuario"']);
    if (opts.q) qb.andWhere('t.name ILIKE :q', { q: `%${opts.q}%` });
    const total = await qb.getCount();
    const rows = await qb.orderBy('t.name', 'ASC').offset((page - 1) * limit).limit(limit).getRawMany();

    const data = rows.map((r) => ({
      tenantId: r.tenantId, nome: r.nome, cidade: r.cidade, estado: r.estado,
      permissoes: this.intersecao(r.permissoesRelacao ?? {}, r.permissoesUsuario ?? {}),
    }));
    return { data, meta: { total, page, limit } };
  }

  // ── Controladoria oficial do tenant selecionado (NÃO recalcula) ─────────
  async dre(user: RequestingUser, tenantId: string, ano: number, mes: number, regime: RegimeContabil) {
    await this.assertPortalAccess(user, tenantId, { modulo: 'controladoria', acao: 'view' });
    return this.controladoria.dreTenant(tenantId, ano, mes, regime);
  }
  async fluxoCaixa(user: RequestingUser, tenantId: string, ano: number, mes: number) {
    const ctx = await this.assertPortalAccess(user, tenantId, { modulo: 'controladoria', acao: 'view' });
    // fluxoCaixa/indicadores do agg pedem o RequestingUser p/ resolver escopo —
    // passamos um "usuário" já resolvido para o tenant autorizado.
    return this.controladoria.fluxoCaixa({ role: user.role, tenantId: ctx.tenantId, sub: user.sub } as never, undefined, ano, mes);
  }
  async indicadores(user: RequestingUser, tenantId: string, ano: number, mes: number, regime: RegimeContabil) {
    const ctx = await this.assertPortalAccess(user, tenantId, { modulo: 'controladoria', acao: 'view' });
    return this.controladoria.indicadores({ role: user.role, tenantId: ctx.tenantId, sub: user.sub } as never, undefined, ano, mes, regime);
  }

  // ── Documentos da franquia autorizada ──────────────────────────────────
  async listDocumentos(user: RequestingUser, tenantId: string, opts: { page?: number; limit?: number } = {}) {
    await this.assertPortalAccess(user, tenantId, { modulo: 'documentos', acao: 'view' });
    const limit = Math.min(Math.max(Number(opts.limit) || 100, 1), 500);
    const page = Math.max(Number(opts.page) || 1, 1);
    const [rows, total] = await this.docRepo.createQueryBuilder('d')
      .select(['d.id', 'd.nome', 'd.categoria', 'd.tipoArquivo', 'd.tamanhoBytes', 'd.autor', 'd.franquiaNome', 'd.status', 'd.criadoEm'])
      .where('d.tenant_id = :tenantId', { tenantId })
      .orderBy('d.created_at', 'DESC')
      .skip((page - 1) * limit).take(limit)
      .getManyAndCount();
    return { data: rows, meta: { total, page, limit } };
  }

  async downloadDocumento(user: RequestingUser, tenantId: string, docId: string) {
    const ctx = await this.assertPortalAccess(user, tenantId, { modulo: 'documentos', acao: 'download' });
    const doc = await this.docRepo.findOne({ where: { id: docId } });
    if (!doc || doc.tenantId !== tenantId) throw new NotFoundException('Documento não encontrado');
    void this.auditLogsService.log({
      tenantId, userId: user.sub, action: 'CONTAB_PORTAL_DOCUMENTO_DOWNLOAD',
      resource: 'contabilidade_portal', resourceId: docId,
      metadata: { escritorioId: ctx.firmId, accountingUserId: ctx.accountingUserId },
    });
    return { nome: doc.nome, tipoArquivo: doc.tipoArquivo, arquivo: doc.arquivo };
  }

  // ── Reconciliação Portal × Controladoria (prova de consistência) ────────
  async reconciliacao(user: RequestingUser, tenantId: string, ano: number, mes: number, regime: RegimeContabil) {
    await this.assertPortalAccess(user, tenantId, { modulo: 'controladoria', acao: 'view' });
    const oficial = await this.controladoria.dreTenant(tenantId, ano, mes, regime);
    const portal = await this.dre(user, tenantId, ano, mes, regime);
    const dif = Math.round((portal.resultadoOperacional - oficial.resultadoOperacional) * 100) / 100;
    return { tenantId, periodo: oficial.periodo, regime, diferenca: dif, ok: Math.abs(dif) <= 0.01, oficial: oficial.resultadoOperacional, portal: portal.resultadoOperacional };
  }
}
