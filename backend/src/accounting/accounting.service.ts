import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { hashPassword } from '../common/utils/password.util';
import { ConfigService } from '@nestjs/config';
import { AccountingFirm, AccountingFirmStatusAcesso } from './entities/accounting-firm.entity';
import { AccountingUser } from './entities/accounting-user.entity';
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

  async listFirms(tenantId?: string): Promise<AccountingFirm[]> {
    const q = this.firmRepo.createQueryBuilder('e').orderBy('e.nome_fantasia', 'ASC');
    if (tenantId) q.where('e.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  // requester opcional: chamado internamente por update/remove/bloquear/etc. sem
  // requester (a checagem de tenant já é feita por eles logo em seguida, sobre o
  // mesmo registro) — só a rota pública GET /escritorios/:id passa requester aqui.
  async getFirm(id: string, requester?: RequestingUser): Promise<AccountingFirm> {
    const firm = await this.firmRepo.findOne({ where: { id } });
    if (!firm) throw new NotFoundException('Escritório contábil não encontrado');
    if (requester) assertTenantAccess(firm.tenantId, requester);
    return firm;
  }

  async createFirm(tenantId: string | null, dto: CreateAccountingFirmDto, actingUserId?: string): Promise<{ firm: AccountingFirm; senhaGerada?: string }> {
    let userId: string | null = null;
    let statusAcesso = AccountingFirmStatusAcesso.INATIVO;
    let senhaGerada: string | undefined;

    if (dto.possuiAcesso) {
      if (!dto.emailAcesso || !dto.login || !dto.perfilAcesso) {
        throw new BadRequestException('E-mail de acesso, login e perfil de acesso são obrigatórios quando o escritório possui acesso ao sistema.');
      }
      const role = resolveRole(dto.perfilAcesso);
      senhaGerada = dto.senhaManual?.trim() || gerarSenhaTemporaria();
      const user = await this.usersService.create({
        name: dto.nomeFantasia,
        email: dto.emailAcesso,
        password: senhaGerada,
        role,
        tenantId: tenantId ?? undefined,
        permissoes: paraPermissoesUser(dto.permissoes),
      });
      userId = user.id;
      statusAcesso = AccountingFirmStatusAcesso.CONVITE_ENVIADO;
      await this.enviarCredenciais(dto.emailAcesso, dto.nomeFantasia, dto.login, senhaGerada);
    }

    const { senhaManual: _senhaManual, ...campos } = dto;
    const novo = await this.firmRepo.save(this.firmRepo.create({ ...campos, tenantId, userId, statusAcesso } as unknown as Partial<AccountingFirm>));
    await this.audit(tenantId, actingUserId, 'CONTAB_ESCRITORIO_CRIACAO', novo.id);
    if (userId) await this.audit(tenantId, actingUserId, 'CONTAB_ESCRITORIO_ACESSO_CRIADO', novo.id);

    return { firm: novo, senhaGerada };
  }

  async updateFirm(id: string, dto: UpdateAccountingFirmDto, requester: RequestingUser): Promise<{ firm: AccountingFirm; senhaGerada?: string }> {
    const atual = await this.getFirm(id);
    assertTenantAccess(atual.tenantId, requester);
    const actingUserId = requester.sub;
    const permissoesAlteradas = dto.permissoes !== undefined && JSON.stringify(dto.permissoes) !== JSON.stringify(atual.permissoes);

    let userId = atual.userId;
    let statusAcesso = atual.statusAcesso;
    let senhaGerada: string | undefined;

    if (dto.possuiAcesso && !atual.userId) {
      const emailAcesso = dto.emailAcesso;
      const login = dto.login;
      const perfilAcesso = dto.perfilAcesso;
      if (!emailAcesso || !login || !perfilAcesso) {
        throw new BadRequestException('E-mail de acesso, login e perfil de acesso são obrigatórios para conceder acesso ao sistema.');
      }
      const role = resolveRole(perfilAcesso);
      senhaGerada = gerarSenhaTemporaria();
      const user = await this.usersService.create({
        name: dto.nomeFantasia ?? atual.nomeFantasia,
        email: emailAcesso,
        password: senhaGerada,
        role,
        tenantId: atual.tenantId ?? undefined,
        permissoes: paraPermissoesUser(dto.permissoes ?? atual.permissoes),
      });
      userId = user.id;
      statusAcesso = AccountingFirmStatusAcesso.CONVITE_ENVIADO;
      await this.enviarCredenciais(emailAcesso, dto.nomeFantasia ?? atual.nomeFantasia, login, senhaGerada);
    } else if (dto.possuiAcesso === false && atual.userId) {
      await this.usersService.update(atual.userId, { status: UserStatus.INATIVO });
      statusAcesso = AccountingFirmStatusAcesso.INATIVO;
    } else if (atual.userId && permissoesAlteradas) {
      await this.usersService.update(atual.userId, { permissoes: paraPermissoesUser(dto.permissoes) });
    }

    await this.firmRepo.update(id, { ...dto, userId, statusAcesso } as unknown as Partial<AccountingFirm>);
    await this.audit(atual.tenantId, actingUserId, 'CONTAB_ESCRITORIO_EDICAO', id);
    if (permissoesAlteradas) await this.audit(atual.tenantId, actingUserId, 'CONTAB_ESCRITORIO_PERMISSOES_EDITADAS', id);

    return { firm: await this.getFirm(id), senhaGerada };
  }

  // GATE 7 (CTB-003) — "excluir" o escritório é REVOGAÇÃO, não DELETE físico:
  //  - o login vinculado é DESATIVADO na hora (o jwt.strategy revalida status
  //    por request → o token existente para de funcionar na próxima chamada);
  //  - a linha do escritório vira status=REVOGADO (preserva histórico/auditoria);
  //  - o hard delete só é permitido se NUNCA houve acesso concedido e não há
  //    documentos/obrigações/folha vinculados.
  async removeFirm(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.getFirm(id);
    assertTenantAccess(atual.tenantId, requester);

    if (atual.userId) {
      await this.usersService.update(atual.userId, { status: UserStatus.INATIVO });
    }

    const [docs, obrigs, folha, users] = await Promise.all([
      this.docRepo.count({ where: { tenantId: atual.tenantId } }),
      this.obligationRepo.count({ where: { tenantId: atual.tenantId } }),
      this.payrollRepo.count({ where: { tenantId: atual.tenantId } }),
      this.accUserRepo.count({ where: { escritorioId: id } }),
    ]);
    const temHistorico = atual.userId || docs > 0 || obrigs > 0 || folha > 0 || users > 0;

    if (temHistorico) {
      await this.firmRepo.update(id, {
        status: 'REVOGADO' as any,
        statusAcesso: AccountingFirmStatusAcesso.INATIVO,
      });
      await this.audit(atual.tenantId, requester.sub, 'CONTAB_ESCRITORIO_REVOGADO', id);
    } else {
      await this.firmRepo.delete(id);
      await this.audit(atual.tenantId, requester.sub, 'CONTAB_ESCRITORIO_EXCLUSAO', id);
    }
  }

  async ativarFirm(id: string, requester: RequestingUser): Promise<AccountingFirm> {
    const atual = await this.getFirm(id);
    assertTenantAccess(atual.tenantId, requester);
    if (atual.status === ('REVOGADO' as any)) {
      throw new BadRequestException('Vínculo revogado — cadastre um novo escritório para restabelecer o acesso.');
    }
    // GATE 7 — reativar o escritório reativa o login SÓ se ele não estava
    // explicitamente bloqueado (bloqueio é ação separada, via /bloquear).
    if (atual.userId && atual.statusAcesso !== AccountingFirmStatusAcesso.BLOQUEADO) {
      await this.usersService.update(atual.userId, { status: UserStatus.ATIVO });
      await this.firmRepo.update(id, { statusAcesso: AccountingFirmStatusAcesso.ATIVO });
    }
    await this.firmRepo.update(id, { status: 'ATIVO' as any });
    await this.audit(atual.tenantId, requester.sub, 'CONTAB_ESCRITORIO_ATIVACAO', id);
    return this.getFirm(id);
  }

  async desativarFirm(id: string, requester: RequestingUser): Promise<AccountingFirm> {
    const atual = await this.getFirm(id);
    assertTenantAccess(atual.tenantId, requester);
    // GATE 7 (CTB-004) — desativar o escritório TAMBÉM suspende o login. Antes,
    // o User ficava ATIVO e o contador continuava entrando normalmente.
    if (atual.userId) {
      await this.usersService.update(atual.userId, { status: UserStatus.INATIVO });
    }
    await this.firmRepo.update(id, {
      status: 'INATIVO' as any,
      statusAcesso: AccountingFirmStatusAcesso.INATIVO,
    });
    await this.audit(atual.tenantId, requester.sub, 'CONTAB_ESCRITORIO_DESATIVACAO', id);
    return this.getFirm(id);
  }

  async bloquearAcesso(id: string, requester: RequestingUser): Promise<AccountingFirm> {
    const atual = await this.getFirm(id);
    assertTenantAccess(atual.tenantId, requester);
    if (!atual.userId) throw new BadRequestException('Este escritório não possui acesso ao sistema.');
    await this.usersService.update(atual.userId, { status: UserStatus.BLOQUEADO });
    await this.firmRepo.update(id, { statusAcesso: AccountingFirmStatusAcesso.BLOQUEADO });
    await this.audit(atual.tenantId, requester.sub, 'CONTAB_ESCRITORIO_ACESSO_BLOQUEADO', id);
    return this.getFirm(id);
  }

  async desbloquearAcesso(id: string, requester: RequestingUser): Promise<AccountingFirm> {
    const atual = await this.getFirm(id);
    assertTenantAccess(atual.tenantId, requester);
    if (!atual.userId) throw new BadRequestException('Este escritório não possui acesso ao sistema.');
    await this.usersService.update(atual.userId, { status: UserStatus.ATIVO });
    await this.firmRepo.update(id, { statusAcesso: AccountingFirmStatusAcesso.ATIVO });
    await this.audit(atual.tenantId, requester.sub, 'CONTAB_ESCRITORIO_ACESSO_DESBLOQUEADO', id);
    return this.getFirm(id);
  }

  async resetarSenha(id: string, requester: RequestingUser): Promise<{ firm: AccountingFirm; senhaGerada: string }> {
    const atual = await this.getFirm(id);
    assertTenantAccess(atual.tenantId, requester);
    if (!atual.userId) throw new BadRequestException('Este escritório não possui acesso ao sistema.');
    const senha = gerarSenhaTemporaria();
    const hash = await hashPassword(senha);
    await this.usersService.updatePasswordHash(atual.userId, hash);
    await this.firmRepo.update(id, { statusAcesso: AccountingFirmStatusAcesso.AGUARDANDO_PRIMEIRO_ACESSO });
    await this.enviarCredenciais(atual.emailAcesso ?? atual.emailPrincipal, atual.nomeFantasia, atual.login ?? '', senha);
    await this.audit(atual.tenantId, requester.sub, 'CONTAB_ESCRITORIO_SENHA_RESETADA', id);
    return { firm: await this.getFirm(id), senhaGerada: senha };
  }

  async reenviarCredenciais(id: string, requester: RequestingUser): Promise<{ firm: AccountingFirm; senhaGerada: string }> {
    const atual = await this.getFirm(id);
    assertTenantAccess(atual.tenantId, requester);
    if (!atual.userId) throw new BadRequestException('Este escritório não possui acesso ao sistema.');
    const senha = gerarSenhaTemporaria();
    const hash = await hashPassword(senha);
    await this.usersService.updatePasswordHash(atual.userId, hash);
    await this.enviarCredenciais(atual.emailAcesso ?? atual.emailPrincipal, atual.nomeFantasia, atual.login ?? '', senha);
    await this.audit(atual.tenantId, requester.sub, 'CONTAB_ESCRITORIO_CREDENCIAIS_REENVIADAS', id);
    return { firm: await this.getFirm(id), senhaGerada: senha };
  }

  /* ─── Usuários Contábeis ─────────────────────────────────────────────── */

  async listAccountingUsers(tenantId?: string): Promise<AccountingUser[]> {
    const q = this.accUserRepo.createQueryBuilder('u').orderBy('u.nome', 'ASC');
    if (tenantId) q.where('u.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createAccountingUser(tenantId: string | null, dto: CreateAccountingUserDto, actingUserId?: string): Promise<AccountingUser> {
    // GATE 7 (CTB-007) — o escritório referenciado tem que existir E pertencer
    // ao mesmo tenant. Sem isso, uma franquia podia criar um usuário contábil
    // apontando para o escritório de OUTRA franquia (referência cross-tenant).
    const escritorio = await this.firmRepo.findOne({ where: { id: dto.escritorioId } });
    if (!escritorio) throw new NotFoundException('Escritório contábil não encontrado');
    if ((escritorio.tenantId ?? null) !== (tenantId ?? null)) {
      throw new ForbiddenException('O escritório informado pertence a outra operação.');
    }
    const novo = await this.accUserRepo.save(this.accUserRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, actingUserId, 'CONTAB_USUARIO_CRIACAO', novo.id);
    return novo;
  }

  async updateAccountingUser(id: string, dto: UpdateAccountingUserDto, requester: RequestingUser): Promise<AccountingUser> {
    const atual = await this.accUserRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Usuário contábil não encontrado');
    assertTenantAccess(atual.tenantId, requester);
    if (dto.escritorioId && dto.escritorioId !== atual.escritorioId) {
      const destino = await this.firmRepo.findOne({ where: { id: dto.escritorioId } });
      if (!destino || (destino.tenantId ?? null) !== (atual.tenantId ?? null)) {
        throw new ForbiddenException('O escritório de destino pertence a outra operação.');
      }
    }
    await this.accUserRepo.update(id, dto);
    await this.audit(atual.tenantId, requester.sub, 'CONTAB_USUARIO_EDICAO', id);
    return this.accUserRepo.findOne({ where: { id } }) as Promise<AccountingUser>;
  }

  async removeAccountingUser(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.accUserRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Usuário contábil não encontrado');
    assertTenantAccess(atual.tenantId, requester);
    await this.accUserRepo.delete(id);
    await this.audit(atual.tenantId, requester.sub, 'CONTAB_USUARIO_EXCLUSAO', id);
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
