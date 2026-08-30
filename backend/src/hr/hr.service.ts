import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { hashPassword } from '../common/utils/password.util';
import { ConfigService } from '@nestjs/config';
import { HrDepartment } from './entities/hr-department.entity';
import { HrFuncao } from './entities/hr-funcao.entity';
import { HrEmployee, HrStatusAcesso } from './entities/hr-employee.entity';
import { CreateHrDepartmentDto, UpdateHrDepartmentDto } from './dto/hr-department.dto';
import { CreateHrFuncaoDto, UpdateHrFuncaoDto } from './dto/hr-funcao.dto';
import { CreateHrEmployeeDto, UpdateHrEmployeeDto } from './dto/hr-employee.dto';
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

// RBAC Closure Audit (item 2 §10): bypass de tenant no RH é só MASTER_ROLES
// (MASTER/SUPER). Antes usava ADMIN_ROLES — se HR_ROLES fosse ampliado por
// engano (ex.: readicionar SUPPORT_ADMIN), o papel ganharia acesso cross-tenant
// a CPF/salário/reset-de-senha de todas as franquias. Defesa em profundidade.
function assertTenantAccess(resourceTenantId: string | null | undefined, requester: RequestingUser): void {
  if (MASTER_ROLES.includes(requester.role)) return;
  if ((resourceTenantId ?? null) !== (requester.tenantId ?? null)) {
    throw new ForbiddenException('Acesso negado a recurso de outro tenant');
  }
}

// Mapeamento de "Perfil de Acesso" (tela de RH) para o Role real do RBAC.
// SUPPORT_ADMIN/FINANCIAL_ADMIN/AUDITOR_ADMIN são papéis GLOBAIS da Matriz (ver
// backend/src/roles/roles.enum.ts) — um funcionário de franquia nunca pode recebê-los,
// senão vazaria acesso à rede inteira pra um colaborador de uma única franquia.
// COLABORADOR não tem role própria no RBAC real; mapeado pro MANAGER (o papel de
// tenant menos privilegiado) e restringido de verdade pela árvore de `permissoes`
// (mesmo mecanismo já usado por AdminCargo/ModuleAccessGuard).
const PERFIL_PARA_ROLE: Record<string, Role> = {
  TENANT_ADMIN: Role.TENANT_ADMIN,
  MANAGER: Role.MANAGER,
  SUPPORT_ADMIN: Role.SUPPORT_ADMIN,
  FINANCIAL_ADMIN: Role.FINANCIAL_ADMIN,
  AUDITOR_ADMIN: Role.AUDITOR_ADMIN,
  COLABORADOR: Role.MANAGER,
};
const PERFIS_GLOBAIS = ['SUPPORT_ADMIN', 'FINANCIAL_ADMIN', 'AUDITOR_ADMIN'];

function resolveRole(perfilAcesso: string, tenantId: string | null): Role {
  const role = PERFIL_PARA_ROLE[perfilAcesso];
  if (!role) throw new BadRequestException(`Perfil de acesso "${perfilAcesso}" inválido.`);
  if (tenantId && PERFIS_GLOBAIS.includes(perfilAcesso)) {
    throw new ForbiddenException(`O perfil "${perfilAcesso}" é de escopo global (Matriz) e não pode ser concedido a um funcionário de franquia.`);
  }
  return role;
}

function gerarSenhaTemporaria(): string {
  const parte = Math.random().toString(36).slice(2, 6);
  const numero = Math.floor(Math.random() * 90 + 10);
  return `Td${parte}${numero}!`;
}

// A árvore de permissões do RH é PLANA ({ moduloId: { itemSlug: boolean } }) — o
// User.permissoes real (lido por ModuleAccessGuard) é ANINHADO ({ moduloId: {
// habilitado, itens } }), mesmo formato de AdminCargo/Tenant.enabledModules. Sem
// essa conversão, o guard nunca reconheceria as permissões concedidas pelo RH.
// habilitado = true se pelo menos um item do módulo estiver marcado.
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
export class HrService {
  constructor(
    @InjectRepository(HrDepartment) private readonly deptRepo: Repository<HrDepartment>,
    @InjectRepository(HrFuncao) private readonly funcaoRepo: Repository<HrFuncao>,
    @InjectRepository(HrEmployee) private readonly empRepo: Repository<HrEmployee>,
    private readonly usersService: UsersService,
    private readonly emailService: EmailService,
    private readonly auditLogsService: AuditLogsService,
    private readonly configService: ConfigService,
  ) {}

  private audit(tenantId: string | null, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action, resource: 'hr', resourceId });
  }

  private loginUrl(): string {
    return `${this.configService.get('FRONTEND_URL', 'http://localhost:3000')}/login`;
  }

  private async enviarCredenciais(emailAcesso: string, nome: string, login: string, senha: string): Promise<void> {
    void this.emailService.credenciaisFuncionario(emailAcesso, nome, login || emailAcesso, senha, this.loginUrl());
  }

  /* ─── Departamentos ──────────────────────────────────────────────────── */

  async listDepartments(tenantId?: string): Promise<HrDepartment[]> {
    const q = this.deptRepo.createQueryBuilder('d').orderBy('d.nome', 'ASC');
    if (tenantId) q.where('d.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createDepartment(tenantId: string | null, dto: CreateHrDepartmentDto, userId?: string): Promise<HrDepartment> {
    const novo = await this.deptRepo.save(this.deptRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, userId, 'HR_DEPARTAMENTO_CRIACAO', novo.id);
    return novo;
  }

  async updateDepartment(id: string, dto: UpdateHrDepartmentDto, requester: RequestingUser): Promise<HrDepartment> {
    const atual = await this.deptRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Departamento não encontrado');
    assertTenantAccess(atual.tenantId, requester);
    await this.deptRepo.update(id, dto);
    await this.audit(atual.tenantId, requester.sub, 'HR_DEPARTAMENTO_EDICAO', id);
    return this.deptRepo.findOne({ where: { id } }) as Promise<HrDepartment>;
  }

  async removeDepartment(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.deptRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Departamento não encontrado');
    assertTenantAccess(atual.tenantId, requester);
    await this.deptRepo.delete(id);
    await this.audit(atual.tenantId, requester.sub, 'HR_DEPARTAMENTO_EXCLUSAO', id);
  }

  /* ─── Funções e Cargos ───────────────────────────────────────────────── */

  async listFuncoes(tenantId?: string): Promise<HrFuncao[]> {
    const q = this.funcaoRepo.createQueryBuilder('f').orderBy('f.nome', 'ASC');
    if (tenantId) q.where('f.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createFuncao(tenantId: string | null, dto: CreateHrFuncaoDto, userId?: string): Promise<HrFuncao> {
    const novo = await this.funcaoRepo.save(this.funcaoRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, userId, 'HR_FUNCAO_CRIACAO', novo.id);
    return novo;
  }

  async updateFuncao(id: string, dto: UpdateHrFuncaoDto, requester: RequestingUser): Promise<HrFuncao> {
    const atual = await this.funcaoRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Função não encontrada');
    assertTenantAccess(atual.tenantId, requester);
    await this.funcaoRepo.update(id, dto);
    await this.audit(atual.tenantId, requester.sub, 'HR_FUNCAO_EDICAO', id);
    return this.funcaoRepo.findOne({ where: { id } }) as Promise<HrFuncao>;
  }

  async duplicateFuncao(id: string, requester: RequestingUser): Promise<HrFuncao> {
    const original = await this.funcaoRepo.findOne({ where: { id } });
    if (!original) throw new NotFoundException('Função não encontrada');
    assertTenantAccess(original.tenantId, requester);
    const copia = await this.funcaoRepo.save(this.funcaoRepo.create({
      tenantId: original.tenantId,
      nome: `${original.nome} (Cópia)`,
      descricao: original.descricao,
      departamentoId: original.departamentoId,
      nivelHierarquico: original.nivelHierarquico,
      permissoesPadrao: JSON.parse(JSON.stringify(original.permissoesPadrao)),
    }));
    await this.audit(original.tenantId, requester.sub, 'HR_FUNCAO_DUPLICACAO', copia.id);
    return copia;
  }

  async removeFuncao(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.funcaoRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Função não encontrada');
    assertTenantAccess(atual.tenantId, requester);
    await this.funcaoRepo.delete(id);
    await this.audit(atual.tenantId, requester.sub, 'HR_FUNCAO_EXCLUSAO', id);
  }

  /* ─── Funcionários ───────────────────────────────────────────────────── */

  // ultimoAcesso é sempre resolvido ao vivo a partir do User real vinculado — nunca
  // guardado como coluna própria, pra nunca ficar desatualizado (mesmo motivo de
  // GeofencesService.enrich() resolver cidadeNome por lookup em vez de denormalizar).
  private async enrichEmployees(rows: HrEmployee[]): Promise<any[]> {
    const userIds = rows.map((r) => r.userId).filter((id): id is string => !!id);
    const users = await this.usersService.findByIds(userIds);
    const porId = new Map(users.map((u) => [u.id, u]));
    return rows.map((r) => ({ ...r, ultimoAcesso: (r.userId && porId.get(r.userId)?.lastLoginAt) ?? null }));
  }

  async listEmployees(tenantId?: string): Promise<any[]> {
    const q = this.empRepo.createQueryBuilder('e').orderBy('e.nome', 'ASC');
    if (tenantId) q.where('e.tenant_id = :tenantId', { tenantId });
    const rows = await q.getMany();
    return this.enrichEmployees(rows);
  }

  // requester opcional: chamado internamente por update/remove/bloquear/etc. sem
  // requester (a checagem de tenant já é feita por eles logo em seguida, sobre o
  // mesmo registro) — só a rota pública GET /funcionarios/:id passa requester aqui.
  async getEmployee(id: string, requester?: RequestingUser): Promise<any> {
    const emp = await this.empRepo.findOne({ where: { id } });
    if (!emp) throw new NotFoundException('Funcionário não encontrado');
    if (requester) assertTenantAccess(emp.tenantId, requester);
    const [enriched] = await this.enrichEmployees([emp]);
    return enriched;
  }

  // Retorna a senha gerada (ou a manual) só nesta resposta, de passagem — nunca é
  // persistida em texto puro; a UI mostra uma única vez ("Convite Enviado") e o
  // e-mail real já foi disparado com o mesmo valor.
  async createEmployee(tenantId: string | null, dto: CreateHrEmployeeDto, actingUserId?: string): Promise<{ employee: HrEmployee; senhaGerada?: string }> {
    let userId: string | null = null;
    let statusAcesso = HrStatusAcesso.INATIVO;
    let senhaGerada: string | undefined;

    if (dto.possuiAcesso) {
      if (!dto.emailAcesso || !dto.login || !dto.perfilAcesso) {
        throw new BadRequestException('E-mail de acesso, login e perfil de acesso são obrigatórios quando o funcionário possui acesso ao sistema.');
      }
      const role = resolveRole(dto.perfilAcesso, tenantId);
      senhaGerada = dto.senhaManual?.trim() || gerarSenhaTemporaria();
      const user = await this.usersService.create({
        name: dto.nome,
        email: dto.emailAcesso,
        password: senhaGerada,
        role,
        tenantId: tenantId ?? undefined,
        permissoes: paraPermissoesUser(dto.permissoes),
      });
      userId = user.id;
      statusAcesso = HrStatusAcesso.CONVITE_ENVIADO;
      await this.enviarCredenciais(dto.emailAcesso, dto.nome, dto.login, senhaGerada);
    }

    const { senhaManual: _senhaManual, ...campos } = dto;
    const novo = await this.empRepo.save(this.empRepo.create({ ...campos, tenantId, userId, statusAcesso } as unknown as Partial<HrEmployee>));
    await this.audit(tenantId, actingUserId, 'HR_FUNCIONARIO_CRIACAO', novo.id);
    if (userId) await this.audit(tenantId, actingUserId, 'HR_FUNCIONARIO_ACESSO_CRIADO', novo.id);

    return { employee: novo, senhaGerada };
  }

  async updateEmployee(id: string, dto: UpdateHrEmployeeDto, requester: RequestingUser): Promise<{ employee: HrEmployee; senhaGerada?: string }> {
    const atual = await this.getEmployee(id);
    assertTenantAccess(atual.tenantId, requester);
    const actingUserId = requester.sub;
    const permissoesAlteradas = dto.permissoes !== undefined && JSON.stringify(dto.permissoes) !== JSON.stringify(atual.permissoes);

    let userId = atual.userId;
    let statusAcesso = atual.statusAcesso;
    let senhaGerada: string | undefined;

    if (dto.possuiAcesso && !atual.userId) {
      // Concedendo acesso a um funcionário que ainda não tinha — cria o User agora.
      const emailAcesso = dto.emailAcesso;
      const login = dto.login;
      const perfilAcesso = dto.perfilAcesso;
      if (!emailAcesso || !login || !perfilAcesso) {
        throw new BadRequestException('E-mail de acesso, login e perfil de acesso são obrigatórios para conceder acesso ao sistema.');
      }
      const role = resolveRole(perfilAcesso, atual.tenantId);
      senhaGerada = gerarSenhaTemporaria();
      const user = await this.usersService.create({
        name: dto.nome ?? atual.nome,
        email: emailAcesso,
        password: senhaGerada,
        role,
        tenantId: atual.tenantId ?? undefined,
        permissoes: paraPermissoesUser(dto.permissoes ?? atual.permissoes),
      });
      userId = user.id;
      statusAcesso = HrStatusAcesso.CONVITE_ENVIADO;
      await this.enviarCredenciais(emailAcesso, dto.nome ?? atual.nome, login, senhaGerada);
    } else if (dto.possuiAcesso === false && atual.userId) {
      // Revogando acesso — desativa o User real, mas não apaga o histórico dele.
      await this.usersService.update(atual.userId, { status: UserStatus.INATIVO });
      statusAcesso = HrStatusAcesso.INATIVO;
    } else if (atual.userId && permissoesAlteradas) {
      // Sincroniza o snapshot de permissões no User real (mesmo mecanismo de
      // AdminCargo → User.permissoes) sem precisar de nenhuma outra mudança de acesso.
      await this.usersService.update(atual.userId, { permissoes: paraPermissoesUser(dto.permissoes) });
    }

    await this.empRepo.update(id, { ...dto, userId, statusAcesso } as unknown as Partial<HrEmployee>);
    await this.audit(atual.tenantId, actingUserId, 'HR_FUNCIONARIO_EDICAO', id);
    if (permissoesAlteradas) await this.audit(atual.tenantId, actingUserId, 'HR_FUNCIONARIO_PERMISSOES_EDITADAS', id);

    return { employee: await this.getEmployee(id), senhaGerada };
  }

  async removeEmployee(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.getEmployee(id);
    assertTenantAccess(atual.tenantId, requester);
    await this.empRepo.delete(id);
    await this.audit(atual.tenantId, requester.sub, 'HR_FUNCIONARIO_EXCLUSAO', id);
  }

  async bloquearAcesso(id: string, requester: RequestingUser): Promise<HrEmployee> {
    const atual = await this.getEmployee(id);
    assertTenantAccess(atual.tenantId, requester);
    if (!atual.userId) throw new BadRequestException('Este funcionário não possui acesso ao sistema.');
    await this.usersService.update(atual.userId, { status: UserStatus.BLOQUEADO });
    await this.empRepo.update(id, { statusAcesso: HrStatusAcesso.BLOQUEADO });
    await this.audit(atual.tenantId, requester.sub, 'HR_FUNCIONARIO_ACESSO_BLOQUEADO', id);
    return this.getEmployee(id);
  }

  async desbloquearAcesso(id: string, requester: RequestingUser): Promise<HrEmployee> {
    const atual = await this.getEmployee(id);
    assertTenantAccess(atual.tenantId, requester);
    if (!atual.userId) throw new BadRequestException('Este funcionário não possui acesso ao sistema.');
    await this.usersService.update(atual.userId, { status: UserStatus.ATIVO });
    await this.empRepo.update(id, { statusAcesso: HrStatusAcesso.ATIVO });
    await this.audit(atual.tenantId, requester.sub, 'HR_FUNCIONARIO_ACESSO_DESBLOQUEADO', id);
    return this.getEmployee(id);
  }

  async resetarSenha(id: string, requester: RequestingUser): Promise<{ employee: HrEmployee; senhaGerada: string }> {
    const atual = await this.getEmployee(id);
    assertTenantAccess(atual.tenantId, requester);
    if (!atual.userId) throw new BadRequestException('Este funcionário não possui acesso ao sistema.');
    const senha = gerarSenhaTemporaria();
    const hash = await hashPassword(senha);
    await this.usersService.updatePasswordHash(atual.userId, hash);
    await this.empRepo.update(id, { statusAcesso: HrStatusAcesso.AGUARDANDO_PRIMEIRO_ACESSO });
    await this.enviarCredenciais(atual.emailAcesso ?? atual.email, atual.nome, atual.login ?? '', senha);
    await this.audit(atual.tenantId, requester.sub, 'HR_FUNCIONARIO_SENHA_RESETADA', id);
    return { employee: await this.getEmployee(id), senhaGerada: senha };
  }

  // Sem a senha antiga em texto puro (só o hash fica salvo), reenviar credenciais tem
  // exatamente o mesmo efeito de resetar a senha: gera uma nova e reenvia por e-mail —
  // só muda a ação registrada na auditoria.
  async reenviarCredenciais(id: string, requester: RequestingUser): Promise<{ employee: HrEmployee; senhaGerada: string }> {
    const atual = await this.getEmployee(id);
    assertTenantAccess(atual.tenantId, requester);
    if (!atual.userId) throw new BadRequestException('Este funcionário não possui acesso ao sistema.');
    const senha = gerarSenhaTemporaria();
    const hash = await hashPassword(senha);
    await this.usersService.updatePasswordHash(atual.userId, hash);
    await this.enviarCredenciais(atual.emailAcesso ?? atual.email, atual.nome, atual.login ?? '', senha);
    await this.audit(atual.tenantId, requester.sub, 'HR_FUNCIONARIO_CREDENCIAIS_REENVIADAS', id);
    return { employee: await this.getEmployee(id), senhaGerada: senha };
  }
}
