import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { hashPassword } from '../common/utils/password.util';
import { ConfigService } from '@nestjs/config';
import { AccountingFirm, AccountingFirmStatusAcesso } from './entities/accounting-firm.entity';
import { AccountingUser, AccountingUserStatus } from './entities/accounting-user.entity';
import { AccountingFirmTenant, AccountingFirmTenantStatus } from './entities/accounting-firm-tenant.entity';
import { AccountingUserGrant } from './entities/accounting-user-grant.entity';
import { AccountingDocument } from './entities/accounting-document.entity';
import { FiscalObligation } from './entities/fiscal-obligation.entity';
import { PayrollEntry } from './entities/payroll-entry.entity';
import { HrEmployee } from '../hr/entities/hr-employee.entity';
import { CreateAccountingFirmDto, UpdateAccountingFirmDto } from './dto/accounting-firm.dto';
import { CreateAccountingUserDto, UpdateAccountingUserDto } from './dto/accounting-user.dto';
import { UploadAccountingDocumentDto } from './dto/accounting-document.dto';
import { CreateFiscalObligationDto, UpdateFiscalObligationDto } from './dto/fiscal-obligation.dto';
import { CreatePayrollEntryDto, UpdatePayrollEntryDto } from './dto/payroll-entry.dto';
import { UsersService } from '../users/users.service';
import { UserStatus } from '../users/entities/user.entity';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { EmailService } from '../email/email.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

// ADMIN_ROLES (Matriz) opera globalmente por design (mesmo bypass usado em resolveScope,
// no controller) — franquia (TENANT_ADMIN/MANAGER/FRANCHISEE) só mexe no próprio tenant.
function assertTenantAccess(resourceTenantId: string | null | undefined, requester: RequestingUser): void {
  if (MASTER_ROLES.includes(requester.role)) return;
  if ((resourceTenantId ?? null) !== (requester.tenantId ?? null)) {
    throw new ForbiddenException('Acesso negado a recurso de outro tenant');
  }
}

// GATE 7 (CTB-001/CTB-002) — o login de um escritório de contabilidade externo
// SEMPRE recebe Role.CONTADOR, independente do "perfil de acesso" escolhido.
// CONTADOR só é aceito nas rotas de LEITURA de accounting.controller; qualquer
// outro controller barra no RolesGuard. Antes, os perfis mapeavam para
// TENANT_ADMIN/MANAGER (e o DTO aceitava até FINANCIAL_ADMIN/AUDITOR_ADMIN
// crus), dando ao contador poder de operar a franquia e escrever na
// Controladoria. O "perfil" agora é só rótulo de senioridade dentro do
// escritório — a autorização real é o papel CONTADOR + a árvore de permissões.
const PERFIS_ESCRITORIO = ['CONTADOR', 'ANALISTA_CONTABIL', 'AUXILIAR_CONTABIL'] as const;

function resolveRole(perfilAcesso: string): Role {
  if (!PERFIS_ESCRITORIO.includes(perfilAcesso as (typeof PERFIS_ESCRITORIO)[number])) {
    throw new BadRequestException(
      `Perfil de acesso "${perfilAcesso}" inválido — use ${PERFIS_ESCRITORIO.join(', ')}. ` +
      `Um login de escritório de contabilidade nunca recebe papel operacional da franquia.`,
    );
  }
  return Role.CONTADOR;
}

function gerarSenhaTemporaria(): string {
  const parte = Math.random().toString(36).slice(2, 6);
  const numero = Math.floor(Math.random() * 90 + 10);
  return `Td${parte}${numero}!`;
}

function paraPermissoesUser(
  flat: Record<string, Record<string, boolean>> | undefined,
): Record<string, { habilitado: boolean; itens: Record<string, boolean> }> | undefined {
  if (!flat) return undefined;
  const resultado: Record<string, { habilitado: boolean; itens: Record<string, boolean> }> = {};
  for (const [moduloId, itens] of Object.entries(flat)) {
    resultado[moduloId] = { habilitado: Object.values(itens).some(Boolean), itens };
  }
  return resultado;
}

@Injectable()
export class AccountingService {
  constructor(
    @InjectRepository(AccountingFirm) private readonly firmRepo: Repository<AccountingFirm>,
    @InjectRepository(AccountingUser) private readonly accUserRepo: Repository<AccountingUser>,
    @InjectRepository(AccountingFirmTenant) private readonly firmTenantRepo: Repository<AccountingFirmTenant>,
    @InjectRepository(AccountingUserGrant) private readonly grantRepo: Repository<AccountingUserGrant>,
    @InjectRepository(AccountingDocument) private readonly docRepo: Repository<AccountingDocument>,
    @InjectRepository(FiscalObligation) private readonly obligationRepo: Repository<FiscalObligation>,
    @InjectRepository(PayrollEntry) private readonly payrollRepo: Repository<PayrollEntry>,
    @InjectRepository(HrEmployee) private readonly employeeRepo: Repository<HrEmployee>,
    private readonly usersService: UsersService,
    private readonly emailService: EmailService,
    private readonly auditLogsService: AuditLogsService,
    private readonly configService: ConfigService,
  ) {}

  private audit(tenantId: string | null, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action, resource: 'contabilidade', resourceId });
  }

  private loginUrl(): string {
    return `${this.configService.get('FRONTEND_URL', 'http://localhost:3000')}/login`;
  }

  private async enviarCredenciais(emailAcesso: string, nome: string, login: string, senha: string): Promise<void> {
    void this.emailService.credenciaisFuncionario(emailAcesso, nome, login || emailAcesso, senha, this.loginUrl());
  }

  /* ─── Escritórios Contábeis ──────────────────────────────────────────── */

  // GATE 7.1 — a franquia vê os escritórios COM OS QUAIS TEM RELAÇÃO (join),
  // com o status/permissões DA RELAÇÃO (não do escritório global).
  async listFirms(tenantId?: string): Promise<Array<AccountingFirm & { relacaoStatus?: string; relacaoPermissoes?: unknown }>> {
    if (!tenantId) {
      return this.firmRepo.createQueryBuilder('e').orderBy('e.nome_fantasia', 'ASC').getMany() as never;
    }
    const rows = await this.firmRepo.createQueryBuilder('e')
      .innerJoin(AccountingFirmTenant, 'rel', 'rel.accounting_firm_id = e.id AND rel.tenant_id = :t', { t: tenantId })
      .addSelect('rel.status', 'rel_status').addSelect('rel.permissoes', 'rel_permissoes')
      .orderBy('e.nome_fantasia', 'ASC').getRawAndEntities();
    return rows.entities.map((e, i) => Object.assign(e, {
      relacaoStatus: rows.raw[i]?.rel_status, relacaoPermissoes: rows.raw[i]?.rel_permissoes,
    }));
  }

  async getFirm(id: string, requester?: RequestingUser): Promise<AccountingFirm> {
    const firm = await this.firmRepo.findOne({ where: { id } });
    if (!firm) throw new NotFoundException('Escritório contábil não encontrado');
    // GATE 7.1 — franquia só vê o escritório se tiver relação com ele.
    if (requester && !MASTER_ROLES.includes(requester.role)) {
      if (!requester.tenantId) throw new ForbiddenException('Usuário sem franquia vinculada');
      const rel = await this.firmTenantRepo.findOne({ where: { accountingFirmId: id, tenantId: requester.tenantId } });
      if (!rel) throw new ForbiddenException('Acesso negado a recurso de outro tenant');
    }
    return firm;
  }

  // GATE 7.1 — "cadastrar escritório" pela franquia:
  //  1. escritório é entidade GLOBAL identificada por CNPJ — se já existir,
  //     REUSA (não duplica). tenant_id da firm = quem cadastrou primeiro.
  //  2. cria a RELAÇÃO (accounting_firm_tenants) desta franquia com o escritório,
  //     com status/permissões próprios.
  //  3. se possuiAcesso: usuário do escritório (accounting_users) com login
  //     próprio (users.role = CONTADOR) — reusa se o e-mail já for de um usuário
  //     do mesmo escritório; + grant (accounting_user_grants) para esta franquia.
  async createFirm(tenantId: string | null, dto: CreateAccountingFirmDto, actingUserId?: string): Promise<{ firm: AccountingFirm; senhaGerada?: string }> {
    if (!tenantId) throw new BadRequestException('É preciso o contexto da franquia para vincular um escritório.');
    const cnpj = (dto.cnpj ?? '').replace(/\D/g, '');
    if (!cnpj) throw new BadRequestException('CNPJ do escritório é obrigatório.');

    let firm = await this.firmRepo.createQueryBuilder('f')
      .where(`regexp_replace(f.cnpj, '\\D', '', 'g') = :cnpj`, { cnpj }).getOne();
    const { senhaManual: _s, permissoes: permsDto, possuiAcesso, emailAcesso, login, perfilAcesso, ...campos } = dto;

    if (!firm) {
      firm = await this.firmRepo.save(this.firmRepo.create({ ...campos, cnpj, tenantId, userId: null } as unknown as Partial<AccountingFirm>));
      await this.audit(tenantId, actingUserId, 'CONTAB_ESCRITORIO_CRIACAO', firm.id);
    }

    // relação franquia ↔ escritório (uma por franquia)
    let rel = await this.firmTenantRepo.findOne({ where: { accountingFirmId: firm.id, tenantId } });
    if (!rel) {
      rel = await this.firmTenantRepo.save(this.firmTenantRepo.create({
        accountingFirmId: firm.id, tenantId, status: AccountingFirmTenantStatus.ATIVO,
        permissoes: permsDto ?? {}, convidadoEm: new Date(), ativoEm: new Date(),
      }));
      await this.audit(tenantId, actingUserId, 'CONTAB_RELACAO_CRIADA', rel.id);
    } else {
      await this.firmTenantRepo.update(rel.id, {
        status: AccountingFirmTenantStatus.ATIVO, revogadoEm: null, ativoEm: new Date(),
        ...(permsDto ? { permissoes: permsDto } : {}),
      });
    }

    let senhaGerada: string | undefined;
    if (possuiAcesso) {
      if (!emailAcesso || !login || !perfilAcesso) {
        throw new BadRequestException('E-mail de acesso, login e perfil de acesso são obrigatórios quando o escritório possui acesso ao sistema.');
      }
      resolveRole(perfilAcesso); // valida o perfil; o papel é sempre CONTADOR

      let accUser = await this.accUserRepo.findOne({ where: { escritorioId: firm.id, email: emailAcesso } });
      if (!accUser) {
        senhaGerada = _s?.trim() || gerarSenhaTemporaria();
        const loginUser = await this.usersService.create({
          name: dto.nomeFantasia, email: emailAcesso, password: senhaGerada,
          role: Role.CONTADOR, tenantId: undefined, // CONTADOR não é escopado a tenant — o acesso vem dos grants
        });
        accUser = await this.accUserRepo.save(this.accUserRepo.create({
          escritorioId: firm.id, tenantId: null, nome: dto.nomeFantasia, cargo: perfilAcesso,
          email: emailAcesso, status: AccountingUserStatus.ATIVO, userId: loginUser.id,
        }));
        await this.enviarCredenciais(emailAcesso, dto.nomeFantasia, login, senhaGerada);
        await this.audit(tenantId, actingUserId, 'CONTAB_ESCRITORIO_ACESSO_CRIADO', accUser.id);
      }

      // grant do usuário para ESTA franquia
      const existingGrant = await this.grantRepo.findOne({ where: { accountingUserId: accUser.id, tenantId } });
      if (!existingGrant) {
        await this.grantRepo.save(this.grantRepo.create({ accountingUserId: accUser.id, tenantId, permissoes: permsDto ?? {} }));
      } else if (permsDto) {
        await this.grantRepo.update(existingGrant.id, { permissoes: permsDto });
      }
      await this.audit(tenantId, actingUserId, 'CONTAB_GRANT_CONCEDIDO', accUser.id);
    }

    return { firm: await this.getFirm(firm.id), senhaGerada };
  }

  // GATE 7.1 — lifecycle da RELAÇÃO (por franquia). Revogar uma franquia não
  // toca as outras nem o escritório global.
  async mudarStatusRelacao(firmId: string, tenantId: string, novo: AccountingFirmTenantStatus, requester: RequestingUser): Promise<AccountingFirmTenant> {
    assertTenantAccess(tenantId, requester);
    const rel = await this.firmTenantRepo.findOne({ where: { accountingFirmId: firmId, tenantId } });
    if (!rel) throw new NotFoundException('Relação franquia ↔ escritório não encontrada');
    const patch: Partial<AccountingFirmTenant> = { status: novo };
    if (novo === AccountingFirmTenantStatus.REVOGADO) patch.revogadoEm = new Date();
    if (novo === AccountingFirmTenantStatus.ATIVO) { patch.ativoEm = new Date(); patch.revogadoEm = null; }
    await this.firmTenantRepo.update(rel.id, patch);
    await this.audit(tenantId, requester.sub, `CONTAB_RELACAO_${novo}`, rel.id);
    return this.firmTenantRepo.findOne({ where: { id: rel.id } }) as Promise<AccountingFirmTenant>;
  }

  // GATE 7.1 — editar o escritório pela franquia: dados cadastrais no escritório
  // GLOBAL (compartilhado — só campos neutros); `permissoes` vai para a RELAÇÃO
  // desta franquia, não para o escritório nem para o User. Login não é mais
  // provisionado aqui (é no createFirm / endpoint dedicado de usuário).
  async updateFirm(id: string, dto: UpdateAccountingFirmDto, requester: RequestingUser): Promise<{ firm: AccountingFirm; senhaGerada?: string }> {
    const atual = await this.getFirm(id, requester); // já valida relação
    const rel = requester.tenantId
      ? await this.firmTenantRepo.findOne({ where: { accountingFirmId: id, tenantId: requester.tenantId } })
      : null;

    const { permissoes, possuiAcesso: _pa, emailAcesso: _ea, login: _lg, perfilAcesso: _pf, ...cadastrais } = dto;

    if (Object.keys(cadastrais).length) {
      await this.firmRepo.update(id, cadastrais as unknown as Partial<AccountingFirm>);
    }
    if (permissoes !== undefined && rel) {
      await this.firmTenantRepo.update(rel.id, { permissoes });
      await this.audit(requester.tenantId ?? null, requester.sub, 'CONTAB_RELACAO_PERMISSOES_EDITADAS', rel.id);
    }
    await this.audit(requester.tenantId ?? null, requester.sub, 'CONTAB_ESCRITORIO_EDICAO', id);
    return { firm: await this.getFirm(id), senhaGerada: undefined };
  }

  // GATE 7.1 — grant de UM usuário do escritório para UMA franquia (permissões
  // por relação). Substitui "permissao global do usuário".
  async definirGrant(accountingUserId: string, tenantId: string, permissoes: Record<string, Record<string, boolean>>, requester: RequestingUser): Promise<AccountingUserGrant> {
    assertTenantAccess(tenantId, requester);
    const accUser = await this.accUserRepo.findOne({ where: { id: accountingUserId } });
    if (!accUser) throw new NotFoundException('Usuário do escritório não encontrado');
    const rel = await this.firmTenantRepo.findOne({ where: { accountingFirmId: accUser.escritorioId, tenantId } });
    if (!rel) throw new ForbiddenException('O escritório desse usuário não está vinculado a esta franquia.');
    const existing = await this.grantRepo.findOne({ where: { accountingUserId, tenantId } });
    const saved = existing
      ? (await this.grantRepo.update(existing.id, { permissoes }), await this.grantRepo.findOne({ where: { id: existing.id } }))
      : await this.grantRepo.save(this.grantRepo.create({ accountingUserId, tenantId, permissoes }));
    await this.audit(tenantId, requester.sub, 'CONTAB_GRANT_DEFINIDO', accountingUserId);
    return saved as AccountingUserGrant;
  }

  async revogarGrant(accountingUserId: string, tenantId: string, requester: RequestingUser): Promise<void> {
    assertTenantAccess(tenantId, requester);
    await this.grantRepo.delete({ accountingUserId, tenantId });
    await this.audit(tenantId, requester.sub, 'CONTAB_GRANT_REVOGADO', accountingUserId);
  }

  // GATE 7.1 — "excluir" o escritório pela franquia = REVOGAR A RELAÇÃO desta
  // franquia. O escritório global e as relações das OUTRAS franquias ficam
  // intactos. O hard delete da firm só quando não sobra nenhuma relação
  // (limpeza), e só p/ papel de Matriz.
  async removeFirm(id: string, requester: RequestingUser): Promise<void> {
    const firm = await this.firmRepo.findOne({ where: { id } });
    if (!firm) throw new NotFoundException('Escritório contábil não encontrado');
    const tenantId = requester.tenantId ?? null;

    if (tenantId) {
      await this.mudarStatusRelacao(id, tenantId, AccountingFirmTenantStatus.REVOGADO, requester);
    }
    const restantes = await this.firmTenantRepo.count({
      where: { accountingFirmId: id },
    });
    const ativasOuSuspensas = await this.firmTenantRepo
      .createQueryBuilder('r').where('r.accounting_firm_id = :id', { id })
      .andWhere("r.status IN ('ATIVO','SUSPENSO')").getCount();

    if (MASTER_ROLES.includes(requester.role) && ativasOuSuspensas === 0 && restantes <= 1) {
      await this.firmRepo.delete(id);
      await this.audit(tenantId, requester.sub, 'CONTAB_ESCRITORIO_EXCLUSAO', id);
    }
  }

  async ativarFirm(id: string, requester: RequestingUser): Promise<AccountingFirmTenant> {
    if (!requester.tenantId) throw new BadRequestException('Contexto de franquia obrigatório.');
    return this.mudarStatusRelacao(id, requester.tenantId, AccountingFirmTenantStatus.ATIVO, requester);
  }

  // GATE 7.1 — desativar pela franquia = SUSPENDER a relação desta franquia
  // (as outras franquias do escritório continuam). Suspender ≠ revogar.
  async desativarFirm(id: string, requester: RequestingUser): Promise<AccountingFirmTenant> {
    if (!requester.tenantId) throw new BadRequestException('Contexto de franquia obrigatório.');
    return this.mudarStatusRelacao(id, requester.tenantId, AccountingFirmTenantStatus.SUSPENSO, requester);
  }

  // GATE 7.1 — bloquear/desbloquear atuam nos LOGINS do escritório com grant
  // para a franquia do requester (não mais num único user na firm).
  private async usersDoEscritorioNoTenant(firmId: string, tenantId: string): Promise<string[]> {
    const rows = await this.accUserRepo.createQueryBuilder('u')
      .innerJoin(AccountingUserGrant, 'g', 'g.accounting_user_id = u.id AND g.tenant_id = :t', { t: tenantId })
      .where('u.escritorio_id = :f', { f: firmId })
      .andWhere('u.user_id IS NOT NULL')
      .select('u.user_id', 'userId').getRawMany();
    return rows.map((r) => r.userId);
  }

  async bloquearAcesso(id: string, requester: RequestingUser): Promise<{ bloqueados: number }> {
    assertTenantAccess(requester.tenantId ?? null, requester);
    const ids = await this.usersDoEscritorioNoTenant(id, requester.tenantId as string);
    for (const uid of ids) await this.usersService.update(uid, { status: UserStatus.BLOQUEADO });
    await this.audit(requester.tenantId ?? null, requester.sub, 'CONTAB_ESCRITORIO_ACESSO_BLOQUEADO', id);
    return { bloqueados: ids.length };
  }

  async desbloquearAcesso(id: string, requester: RequestingUser): Promise<{ desbloqueados: number }> {
    assertTenantAccess(requester.tenantId ?? null, requester);
    const ids = await this.usersDoEscritorioNoTenant(id, requester.tenantId as string);
    for (const uid of ids) await this.usersService.update(uid, { status: UserStatus.ATIVO });
    await this.audit(requester.tenantId ?? null, requester.sub, 'CONTAB_ESCRITORIO_ACESSO_DESBLOQUEADO', id);
    return { desbloqueados: ids.length };
  }

  async resetarSenha(id: string, requester: RequestingUser): Promise<{ senhaGerada: string; usuarios: number }> {
    assertTenantAccess(requester.tenantId ?? null, requester);
    const ids = await this.usersDoEscritorioNoTenant(id, requester.tenantId as string);
    if (!ids.length) throw new BadRequestException('Nenhum login de escritório para esta franquia.');
    const senha = gerarSenhaTemporaria();
    const hash = await hashPassword(senha);
    for (const uid of ids) await this.usersService.updatePasswordHash(uid, hash);
    await this.audit(requester.tenantId ?? null, requester.sub, 'CONTAB_ESCRITORIO_SENHA_RESETADA', id);
    return { senhaGerada: senha, usuarios: ids.length };
  }

  async reenviarCredenciais(id: string, requester: RequestingUser): Promise<{ senhaGerada: string; usuarios: number }> {
    return this.resetarSenha(id, requester);
  }

  // GATE 7.1 — a franquia só pode referenciar um escritório com o qual tem
  // relação. `assertFirmRelacionada` substitui o antigo check por firm.tenantId.
  private async assertFirmRelacionada(firmId: string, requester: RequestingUser): Promise<void> {
    if (MASTER_ROLES.includes(requester.role)) return;
    if (!requester.tenantId) throw new ForbiddenException('Usuário sem franquia vinculada');
    const rel = await this.firmTenantRepo.findOne({ where: { accountingFirmId: firmId, tenantId: requester.tenantId } });
    if (!rel) throw new ForbiddenException('Seu escritório não está vinculado a esta franquia.');
  }

  /* ─── Usuários Contábeis ─────────────────────────────────────────────── */

  async listAccountingUsers(tenantId?: string): Promise<AccountingUser[]> {
    // GATE 7.1 — os usuários da equipe do escritório relacionado a esta franquia
    if (!tenantId) return this.accUserRepo.createQueryBuilder('u').orderBy('u.nome', 'ASC').getMany();
    return this.accUserRepo.createQueryBuilder('u')
      .innerJoin(AccountingFirmTenant, 'rel', 'rel.accounting_firm_id = u.escritorio_id AND rel.tenant_id = :t', { t: tenantId })
      .orderBy('u.nome', 'ASC').getMany();
  }

  async createAccountingUser(tenantId: string | null, dto: CreateAccountingUserDto, actingUserId?: string): Promise<AccountingUser> {
    // GATE 7 (CTB-007) + 7.1 — o escritório referenciado tem que existir E ter
    // relação com a franquia do requester (não mais firm.tenantId).
    const escritorio = await this.firmRepo.findOne({ where: { id: dto.escritorioId } });
    if (!escritorio) throw new NotFoundException('Escritório contábil não encontrado');
    if (tenantId) {
      const rel = await this.firmTenantRepo.findOne({ where: { accountingFirmId: dto.escritorioId, tenantId } });
      if (!rel) throw new ForbiddenException('O escritório informado não está vinculado a esta franquia.');
    }
    const novo = await this.accUserRepo.save(this.accUserRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, actingUserId, 'CONTAB_USUARIO_CRIACAO', novo.id);
    return novo;
  }

  async updateAccountingUser(id: string, dto: UpdateAccountingUserDto, requester: RequestingUser): Promise<AccountingUser> {
    const atual = await this.accUserRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Usuário contábil não encontrado');
    await this.assertFirmRelacionada(atual.escritorioId, requester);
    const { escritorioId: _e, ...campos } = dto; // não deixa mover de escritório
    await this.accUserRepo.update(id, campos);
    await this.audit(requester.tenantId ?? null, requester.sub, 'CONTAB_USUARIO_EDICAO', id);
    return this.accUserRepo.findOne({ where: { id } }) as Promise<AccountingUser>;
  }

  // GATE 7.1 (§29) — desativar o usuário do escritório: perde acesso a TODAS as
  // franquias na hora (o login vira INATIVO; jwt.strategy revalida por request).
  async removeAccountingUser(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.accUserRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Usuário contábil não encontrado');
    await this.assertFirmRelacionada(atual.escritorioId, requester);
    if (atual.userId) await this.usersService.update(atual.userId, { status: UserStatus.INATIVO });
    await this.accUserRepo.update(id, { status: AccountingUserStatus.INATIVO });
    await this.audit(requester.tenantId ?? null, requester.sub, 'CONTAB_USUARIO_EXCLUSAO', id);
  }

  /* ─── Documentos Contábeis ───────────────────────────────────────────── */

  // GATE 7 (CTB-006) — a listagem NÃO devolve mais o `arquivo` (base64 inline).
  // Antes, GET /accounting/documentos trazia o conteúdo de TODOS os documentos
  // de uma vez (payloads de MBs, sem paginação). O binário só é entregue pelo
  // endpoint dedicado de download, que checa tenant e registra auditoria.
  private static readonly DOC_LIST_FIELDS: (keyof AccountingDocument)[] = [
    'id', 'tenantId', 'nome', 'categoria', 'tipoArquivo', 'tamanhoBytes',
    'autor', 'franquiaNome', 'status', 'criadoEm',
  ];

  async listDocuments(tenantId?: string): Promise<Partial<AccountingDocument>[]> {
    const q = this.docRepo.createQueryBuilder('d')
      .select(AccountingService.DOC_LIST_FIELDS.map((f) => `d.${f}`))
      .orderBy('d.created_at', 'DESC')
      .take(500);
    if (tenantId) q.where('d.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  // Único caminho para obter o binário — tenant-scoped + auditado (§13/§24).
  async getDocumentForDownload(id: string, requester: RequestingUser): Promise<AccountingDocument> {
    const doc = await this.docRepo.findOne({ where: { id } });
    if (!doc) throw new NotFoundException('Documento não encontrado');
    assertTenantAccess(doc.tenantId, requester);
    await this.audit(doc.tenantId, requester.sub, 'CONTAB_DOCUMENTO_DOWNLOAD', id);
    return doc;
  }

  async uploadDocument(tenantId: string | null, dto: UploadAccountingDocumentDto, actingUserId?: string): Promise<Partial<AccountingDocument>> {
    const novo = await this.docRepo.save(this.docRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, actingUserId, 'CONTAB_DOCUMENTO_UPLOAD', novo.id);
    const { arquivo: _arquivo, ...semBinario } = novo;
    return semBinario;
  }

  async removeDocument(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.docRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Documento não encontrado');
    assertTenantAccess(atual.tenantId, requester);
    await this.docRepo.delete(id);
    await this.audit(atual.tenantId, requester.sub, 'CONTAB_DOCUMENTO_EXCLUSAO', id);
  }

  /* ─── Obrigações Fiscais ─────────────────────────────────────────────── */

  async listObligations(tenantId?: string): Promise<FiscalObligation[]> {
    const q = this.obligationRepo.createQueryBuilder('o').orderBy('o.vencimento', 'ASC');
    if (tenantId) q.where('o.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createObligation(tenantId: string | null, dto: CreateFiscalObligationDto, actingUserId?: string): Promise<FiscalObligation> {
    const novo = await this.obligationRepo.save(this.obligationRepo.create({ ...dto, tenantId } as unknown as Partial<FiscalObligation>));
    await this.audit(tenantId, actingUserId, 'CONTAB_OBRIGACAO_CRIACAO', novo.id);
    return novo;
  }

  async updateObligation(id: string, dto: UpdateFiscalObligationDto, requester: RequestingUser): Promise<FiscalObligation> {
    const atual = await this.obligationRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Obrigação fiscal não encontrada');
    assertTenantAccess(atual.tenantId, requester);
    await this.obligationRepo.update(id, dto as unknown as Partial<FiscalObligation>);
    await this.audit(atual.tenantId, requester.sub, 'CONTAB_OBRIGACAO_EDICAO', id);
    return this.obligationRepo.findOne({ where: { id } }) as Promise<FiscalObligation>;
  }

  async removeObligation(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.obligationRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Obrigação fiscal não encontrada');
    assertTenantAccess(atual.tenantId, requester);
    await this.obligationRepo.delete(id);
    await this.audit(atual.tenantId, requester.sub, 'CONTAB_OBRIGACAO_EXCLUSAO', id);
  }

  /* ─── Folha de Pagamento ─────────────────────────────────────────────── */

  private async enrichPayroll(rows: PayrollEntry[]): Promise<any[]> {
    const ids = rows.map((r) => r.funcionarioId).filter((id): id is string => !!id);
    const employees = ids.length ? await this.employeeRepo.find({ where: ids.map((id) => ({ id })) }) : [];
    const nomes = new Map(employees.map((e) => [e.id, e.nome]));
    return rows.map((r) => ({ ...r, funcionarioNome: nomes.get(r.funcionarioId) ?? 'Funcionário removido' }));
  }

  async listPayroll(tenantId?: string): Promise<any[]> {
    const q = this.payrollRepo.createQueryBuilder('p').orderBy('p.competencia', 'DESC');
    if (tenantId) q.where('p.tenant_id = :tenantId', { tenantId });
    const rows = await q.getMany();
    return this.enrichPayroll(rows);
  }

  // Colunas DECIMAL do Postgres voltam como string via TypeORM — sem o Number(...)
  // em cada campo, o `+` concatenaria strings em vez de somar ao mesclar uma entity
  // já persistida (ex.: atualizar só o status de um lançamento existente).
  private calcularValorLiquido(dto: { salarioBase: number; descontoInss?: number; descontoIrrf?: number; outrosDescontos?: number; valeTransporte?: number; valeRefeicao?: number; outrosBeneficios?: number }): number {
    const descontos = Number(dto.descontoInss ?? 0) + Number(dto.descontoIrrf ?? 0) + Number(dto.outrosDescontos ?? 0);
    const beneficios = Number(dto.valeTransporte ?? 0) + Number(dto.valeRefeicao ?? 0) + Number(dto.outrosBeneficios ?? 0);
    const valorLiquido = Number((Number(dto.salarioBase) - descontos + beneficios).toFixed(2));
    // Descontos digitados errado (maiores que salário + benefícios) não devem virar um
    // lançamento de folha com valor líquido negativo silencioso.
    if (valorLiquido < 0) {
      throw new BadRequestException('Valor líquido não pode ser negativo — confira os descontos informados.');
    }
    return valorLiquido;
  }

  async createPayrollEntry(tenantId: string | null, dto: CreatePayrollEntryDto, actingUserId?: string): Promise<any> {
    const valorLiquido = this.calcularValorLiquido(dto);
    const novo = await this.payrollRepo.save(this.payrollRepo.create({ ...dto, tenantId, valorLiquido } as unknown as Partial<PayrollEntry>));
    await this.audit(tenantId, actingUserId, 'CONTAB_FOLHA_CRIACAO', novo.id);
    const [enriched] = await this.enrichPayroll([novo]);
    return enriched;
  }

  async updatePayrollEntry(id: string, dto: UpdatePayrollEntryDto, requester: RequestingUser): Promise<any> {
    const atual = await this.payrollRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Lançamento de folha não encontrado');
    assertTenantAccess(atual.tenantId, requester);
    const mesclado = { ...atual, ...dto };
    const valorLiquido = this.calcularValorLiquido(mesclado);
    await this.payrollRepo.update(id, { ...dto, valorLiquido } as unknown as Partial<PayrollEntry>);
    await this.audit(atual.tenantId, requester.sub, 'CONTAB_FOLHA_EDICAO', id);
    const atualizado = await this.payrollRepo.findOne({ where: { id } });
    const [enriched] = await this.enrichPayroll([atualizado as PayrollEntry]);
    return enriched;
  }

  async removePayrollEntry(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.payrollRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Lançamento de folha não encontrado');
    assertTenantAccess(atual.tenantId, requester);
    await this.payrollRepo.delete(id);
    await this.audit(atual.tenantId, requester.sub, 'CONTAB_FOLHA_EXCLUSAO', id);
  }
}
