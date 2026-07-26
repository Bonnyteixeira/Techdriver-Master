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
import { Role } from '../roles/roles.enum';
import { EmailService } from '../email/email.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

// Mesmo mapeamento/restrição de HrService.resolveRole — SUPPORT_ADMIN/FINANCIAL_ADMIN/
// AUDITOR_ADMIN são papéis GLOBAIS da Matriz, só concedíveis quando o escritório é
// da própria Matriz (tenant_id NULL), nunca de uma franquia específica. CONTADOR/
// ANALISTA_CONTABIL/AUXILIAR_CONTABIL (exclusivos deste módulo, sem role própria no
// RBAC real) mapeiam pra TENANT_ADMIN/MANAGER — restringidos de verdade pela árvore
// de `permissoes` (mesmo mecanismo de AdminCargo/ModuleAccessGuard).
const PERFIL_PARA_ROLE: Record<string, Role> = {
  TENANT_ADMIN: Role.TENANT_ADMIN,
  MANAGER: Role.MANAGER,
  SUPPORT_ADMIN: Role.SUPPORT_ADMIN,
  FINANCIAL_ADMIN: Role.FINANCIAL_ADMIN,
  AUDITOR_ADMIN: Role.AUDITOR_ADMIN,
  COLABORADOR: Role.MANAGER,
  CONTADOR: Role.TENANT_ADMIN,
  ANALISTA_CONTABIL: Role.MANAGER,
  AUXILIAR_CONTABIL: Role.MANAGER,
};
const PERFIS_GLOBAIS = ['SUPPORT_ADMIN', 'FINANCIAL_ADMIN', 'AUDITOR_ADMIN'];

function resolveRole(perfilAcesso: string, tenantId: string | null): Role {
  const role = PERFIL_PARA_ROLE[perfilAcesso];
  if (!role) throw new BadRequestException(`Perfil de acesso "${perfilAcesso}" inválido.`);
  if (tenantId && PERFIS_GLOBAIS.includes(perfilAcesso)) {
    throw new ForbiddenException(`O perfil "${perfilAcesso}" é de escopo global (Matriz) e não pode ser concedido a um escritório de franquia.`);
  }
  return role;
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

  async getFirm(id: string): Promise<AccountingFirm> {
    const firm = await this.firmRepo.findOne({ where: { id } });
    if (!firm) throw new NotFoundException('Escritório contábil não encontrado');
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
      const role = resolveRole(dto.perfilAcesso, tenantId);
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

  async updateFirm(id: string, dto: UpdateAccountingFirmDto, actingUserId?: string): Promise<{ firm: AccountingFirm; senhaGerada?: string }> {
    const atual = await this.getFirm(id);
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
      const role = resolveRole(perfilAcesso, atual.tenantId);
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

  async removeFirm(id: string, actingUserId?: string): Promise<void> {
    const atual = await this.getFirm(id);
    await this.firmRepo.delete(id);
    await this.audit(atual.tenantId, actingUserId, 'CONTAB_ESCRITORIO_EXCLUSAO', id);
  }

  async ativarFirm(id: string, actingUserId?: string): Promise<AccountingFirm> {
    const atual = await this.getFirm(id);
    await this.firmRepo.update(id, { status: 'ATIVO' as any });
    await this.audit(atual.tenantId, actingUserId, 'CONTAB_ESCRITORIO_ATIVACAO', id);
    return this.getFirm(id);
  }

  async desativarFirm(id: string, actingUserId?: string): Promise<AccountingFirm> {
    const atual = await this.getFirm(id);
    await this.firmRepo.update(id, { status: 'INATIVO' as any });
    await this.audit(atual.tenantId, actingUserId, 'CONTAB_ESCRITORIO_DESATIVACAO', id);
    return this.getFirm(id);
  }

  async bloquearAcesso(id: string, actingUserId?: string): Promise<AccountingFirm> {
    const atual = await this.getFirm(id);
    if (!atual.userId) throw new BadRequestException('Este escritório não possui acesso ao sistema.');
    await this.usersService.update(atual.userId, { status: UserStatus.BLOQUEADO });
    await this.firmRepo.update(id, { statusAcesso: AccountingFirmStatusAcesso.BLOQUEADO });
    await this.audit(atual.tenantId, actingUserId, 'CONTAB_ESCRITORIO_ACESSO_BLOQUEADO', id);
    return this.getFirm(id);
  }

  async desbloquearAcesso(id: string, actingUserId?: string): Promise<AccountingFirm> {
    const atual = await this.getFirm(id);
    if (!atual.userId) throw new BadRequestException('Este escritório não possui acesso ao sistema.');
    await this.usersService.update(atual.userId, { status: UserStatus.ATIVO });
    await this.firmRepo.update(id, { statusAcesso: AccountingFirmStatusAcesso.ATIVO });
    await this.audit(atual.tenantId, actingUserId, 'CONTAB_ESCRITORIO_ACESSO_DESBLOQUEADO', id);
    return this.getFirm(id);
  }

  async resetarSenha(id: string, actingUserId?: string): Promise<{ firm: AccountingFirm; senhaGerada: string }> {
    const atual = await this.getFirm(id);
    if (!atual.userId) throw new BadRequestException('Este escritório não possui acesso ao sistema.');
    const senha = gerarSenhaTemporaria();
    const hash = await hashPassword(senha);
    await this.usersService.updatePasswordHash(atual.userId, hash);
    await this.firmRepo.update(id, { statusAcesso: AccountingFirmStatusAcesso.AGUARDANDO_PRIMEIRO_ACESSO });
    await this.enviarCredenciais(atual.emailAcesso ?? atual.emailPrincipal, atual.nomeFantasia, atual.login ?? '', senha);
    await this.audit(atual.tenantId, actingUserId, 'CONTAB_ESCRITORIO_SENHA_RESETADA', id);
    return { firm: await this.getFirm(id), senhaGerada: senha };
  }

  async reenviarCredenciais(id: string, actingUserId?: string): Promise<{ firm: AccountingFirm; senhaGerada: string }> {
    const atual = await this.getFirm(id);
    if (!atual.userId) throw new BadRequestException('Este escritório não possui acesso ao sistema.');
    const senha = gerarSenhaTemporaria();
    const hash = await hashPassword(senha);
    await this.usersService.updatePasswordHash(atual.userId, hash);
    await this.enviarCredenciais(atual.emailAcesso ?? atual.emailPrincipal, atual.nomeFantasia, atual.login ?? '', senha);
    await this.audit(atual.tenantId, actingUserId, 'CONTAB_ESCRITORIO_CREDENCIAIS_REENVIADAS', id);
    return { firm: await this.getFirm(id), senhaGerada: senha };
  }

  /* ─── Usuários Contábeis ─────────────────────────────────────────────── */

  async listAccountingUsers(tenantId?: string): Promise<AccountingUser[]> {
    const q = this.accUserRepo.createQueryBuilder('u').orderBy('u.nome', 'ASC');
    if (tenantId) q.where('u.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createAccountingUser(tenantId: string | null, dto: CreateAccountingUserDto, actingUserId?: string): Promise<AccountingUser> {
    const novo = await this.accUserRepo.save(this.accUserRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, actingUserId, 'CONTAB_USUARIO_CRIACAO', novo.id);
    return novo;
  }

  async updateAccountingUser(id: string, dto: UpdateAccountingUserDto, actingUserId?: string): Promise<AccountingUser> {
    const atual = await this.accUserRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Usuário contábil não encontrado');
    await this.accUserRepo.update(id, dto);
    await this.audit(atual.tenantId, actingUserId, 'CONTAB_USUARIO_EDICAO', id);
    return this.accUserRepo.findOne({ where: { id } }) as Promise<AccountingUser>;
  }

  async removeAccountingUser(id: string, actingUserId?: string): Promise<void> {
    const atual = await this.accUserRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Usuário contábil não encontrado');
    await this.accUserRepo.delete(id);
    await this.audit(atual.tenantId, actingUserId, 'CONTAB_USUARIO_EXCLUSAO', id);
  }

  /* ─── Documentos Contábeis ───────────────────────────────────────────── */

  async listDocuments(tenantId?: string): Promise<AccountingDocument[]> {
    const q = this.docRepo.createQueryBuilder('d').orderBy('d.created_at', 'DESC');
    if (tenantId) q.where('d.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async uploadDocument(tenantId: string | null, dto: UploadAccountingDocumentDto, actingUserId?: string): Promise<AccountingDocument> {
    const novo = await this.docRepo.save(this.docRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, actingUserId, 'CONTAB_DOCUMENTO_UPLOAD', novo.id);
    return novo;
  }

  async removeDocument(id: string, actingUserId?: string): Promise<void> {
    const atual = await this.docRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Documento não encontrado');
    await this.docRepo.delete(id);
    await this.audit(atual.tenantId, actingUserId, 'CONTAB_DOCUMENTO_EXCLUSAO', id);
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

  async updateObligation(id: string, dto: UpdateFiscalObligationDto, actingUserId?: string): Promise<FiscalObligation> {
    const atual = await this.obligationRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Obrigação fiscal não encontrada');
    await this.obligationRepo.update(id, dto as unknown as Partial<FiscalObligation>);
    await this.audit(atual.tenantId, actingUserId, 'CONTAB_OBRIGACAO_EDICAO', id);
    return this.obligationRepo.findOne({ where: { id } }) as Promise<FiscalObligation>;
  }

  async removeObligation(id: string, actingUserId?: string): Promise<void> {
    const atual = await this.obligationRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Obrigação fiscal não encontrada');
    await this.obligationRepo.delete(id);
    await this.audit(atual.tenantId, actingUserId, 'CONTAB_OBRIGACAO_EXCLUSAO', id);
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
    return Number((Number(dto.salarioBase) - descontos + beneficios).toFixed(2));
  }

  async createPayrollEntry(tenantId: string | null, dto: CreatePayrollEntryDto, actingUserId?: string): Promise<any> {
    const valorLiquido = this.calcularValorLiquido(dto);
    const novo = await this.payrollRepo.save(this.payrollRepo.create({ ...dto, tenantId, valorLiquido } as unknown as Partial<PayrollEntry>));
    await this.audit(tenantId, actingUserId, 'CONTAB_FOLHA_CRIACAO', novo.id);
    const [enriched] = await this.enrichPayroll([novo]);
    return enriched;
  }

  async updatePayrollEntry(id: string, dto: UpdatePayrollEntryDto, actingUserId?: string): Promise<any> {
    const atual = await this.payrollRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Lançamento de folha não encontrado');
    const mesclado = { ...atual, ...dto };
    const valorLiquido = this.calcularValorLiquido(mesclado);
    await this.payrollRepo.update(id, { ...dto, valorLiquido } as unknown as Partial<PayrollEntry>);
    await this.audit(atual.tenantId, actingUserId, 'CONTAB_FOLHA_EDICAO', id);
    const atualizado = await this.payrollRepo.findOne({ where: { id } });
    const [enriched] = await this.enrichPayroll([atualizado as PayrollEntry]);
    return enriched;
  }

  async removePayrollEntry(id: string, actingUserId?: string): Promise<void> {
    const atual = await this.payrollRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Lançamento de folha não encontrado');
    await this.payrollRepo.delete(id);
    await this.audit(atual.tenantId, actingUserId, 'CONTAB_FOLHA_EXCLUSAO', id);
  }
}
