import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { hashPassword, assertPasswordPolicy } from '../common/utils/password.util';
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
import { SettingsService } from '../settings/settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  HrSecurityPolicy, DEFAULT_HR_SECURITY_POLICY, parseHrSecurityPolicy, serializeHrSecurityPolicy,
  TEMPO_SESSAO_MIN_MINUTOS, TEMPO_SESSAO_MAX_MINUTOS, TENTATIVAS_LOGIN_MIN, TENTATIVAS_LOGIN_MAX,
} from './hr-security-policy.util';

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

// GATE HR (achado — escalação de privilégio): `resolveRole` só olhava o
// perfil pedido, nunca quem estava pedindo. Um MANAGER (o papel de tenant
// menos privilegiado com acesso ao módulo) conseguia cadastrar um colega —
// ou reeditar o próprio registro de funcionário — com perfilAcesso=
// TENANT_ADMIN, se autopromovendo a administrador da própria franquia.
// MANAGER/FRANCHISEE agora só concedem MANAGER/COLABORADOR; só TENANT_ADMIN
// (dono da franquia) ou a Matriz (MASTER_ROLES) concedem TENANT_ADMIN.
const PERFIS_QUE_MANAGER_PODE_CONCEDER = ['MANAGER', 'COLABORADOR'];

function resolveRole(perfilAcesso: string, tenantId: string | null, requesterRole?: Role): Role {
  const role = PERFIL_PARA_ROLE[perfilAcesso];
  if (!role) throw new BadRequestException(`Perfil de acesso "${perfilAcesso}" inválido.`);
  if (tenantId && PERFIS_GLOBAIS.includes(perfilAcesso)) {
    throw new ForbiddenException(`O perfil "${perfilAcesso}" é de escopo global (Matriz) e não pode ser concedido a um funcionário de franquia.`);
  }
  if (
    requesterRole && !MASTER_ROLES.includes(requesterRole) && requesterRole !== Role.TENANT_ADMIN
    && !PERFIS_QUE_MANAGER_PODE_CONCEDER.includes(perfilAcesso)
  ) {
    throw new ForbiddenException(`Seu papel não pode conceder o perfil de acesso "${perfilAcesso}".`);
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
    private readonly settingsService: SettingsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private audit(tenantId: string | null, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action, resource: 'hr', resourceId });
  }

  private loginUrl(): string {
    return `${this.configService.get('FRONTEND_URL', 'http://localhost:3000')}/login`;
  }

  // GATE HR — Configurações real enforcement: "Enviar Credenciais por
  // E-mail" agora é de fato opcional — quando desligado pelo tenant, a senha
  // gerada continua voltando na resposta da API (pra o admin comunicar por
  // outro canal), mas nenhum e-mail sai.
  private async enviarCredenciaisSePolitica(tenantId: string | null, emailAcesso: string, nome: string, login: string, senha: string): Promise<void> {
    const policy = await this.getPolicy(tenantId);
    if (!policy.enviarCredenciaisPorEmail) return;
    void this.emailService.credenciaisFuncionario(emailAcesso, nome, login || emailAcesso, senha, this.loginUrl());
  }

  /* ─── Configurações (GATE HR — real enforcement) ────────────────────────
   * Persistidas via SettingsService (mesmo key/value já usado por
   * CORRIDAS_CONFIG/FCM/Google Maps) — nenhuma tabela nova, nenhuma segunda
   * fonte de verdade. Lidas de verdade por AuthService no login (MFA
   * obrigatório, tempo de sessão, múltiplos logins, bloqueio automático) e
   * aqui mesmo (política de senha, forçar troca, notificações). */

  async getPolicy(tenantId: string | null): Promise<HrSecurityPolicy> {
    const raw = await this.settingsService.findOwn(tenantId);
    return parseHrSecurityPolicy(raw);
  }

  async updatePolicy(tenantId: string | null, dto: Partial<HrSecurityPolicy>, userId?: string, role?: string): Promise<HrSecurityPolicy> {
    if (dto.tempoSessaoMinutos !== undefined && (dto.tempoSessaoMinutos < TEMPO_SESSAO_MIN_MINUTOS || dto.tempoSessaoMinutos > TEMPO_SESSAO_MAX_MINUTOS)) {
      throw new BadRequestException(`Tempo de sessão deve estar entre ${TEMPO_SESSAO_MIN_MINUTOS} e ${TEMPO_SESSAO_MAX_MINUTOS} minutos.`);
    }
    if (dto.tentativasLogin !== undefined && (dto.tentativasLogin < TENTATIVAS_LOGIN_MIN || dto.tentativasLogin > TENTATIVAS_LOGIN_MAX)) {
      throw new BadRequestException(`Tentativas de login deve estar entre ${TENTATIVAS_LOGIN_MIN} e ${TENTATIVAS_LOGIN_MAX}.`);
    }
    if (dto.politicaSenha !== undefined && !['SIMPLES', 'MEDIA', 'FORTE'].includes(dto.politicaSenha)) {
      throw new BadRequestException('Política de senha inválida.');
    }
    const atual = await this.getPolicy(tenantId);
    const merged: HrSecurityPolicy = { ...atual, ...dto };
    await this.settingsService.upsertMany(tenantId, serializeHrSecurityPolicy(merged), userId, role);
    await this.audit(tenantId, userId, 'HR_CONFIGURACOES_EDICAO', tenantId ?? 'matriz');
    return merged;
  }

  // Notifica os TENANT_ADMIN do tenant (in-app, real — grava em
  // `notifications`, aparece no sino do painel deles) quando a política
  // correspondente está ligada. Best-effort: nunca derruba a operação
  // principal (mesmo racional de todo alerta em security.service.ts).
  private async notificarAdmins(tenantId: string | null, titulo: string, corpo: string): Promise<void> {
    try {
      const { data } = await this.usersService.findAll(tenantId ?? undefined, Role.TENANT_ADMIN, 1, 100);
      await Promise.all(data.map((admin) =>
        this.notificationsService.create(admin.id, tenantId ?? '', titulo, corpo, undefined, undefined, 'hr_policy_alert', 'Recursos Humanos'),
      ));
    } catch { /* best-effort — nunca derruba a ação principal do RH */ }
  }

  /* ─── Departamentos ──────────────────────────────────────────────────── */

  async listDepartments(tenantId?: string): Promise<HrDepartment[]> {
    const q = this.deptRepo.createQueryBuilder('d').orderBy('d.nome', 'ASC');
    if (tenantId) q.where('d.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  // GATE HR (achado — invariante de organograma): gestorResponsavelId de um
  // Departamento/Função/Funcionário nunca era validado — um valor de OUTRO
  // tenant era aceito de cara, e nada impedia A gerenciar B que gerencia A.
  private async assertGestorValido(gestorId: string | null | undefined, tenantId: string | null, employeeId?: string): Promise<void> {
    if (!gestorId) return;
    if (gestorId === employeeId) throw new BadRequestException('Um funcionário não pode ser gestor de si mesmo.');
    const gestor = await this.empRepo.findOne({ where: { id: gestorId } });
    if (!gestor || (gestor.tenantId ?? null) !== (tenantId ?? null)) {
      throw new BadRequestException('Gestor informado não pertence a esta operação.');
    }
    if (!employeeId) return;
    // Sobe a cadeia de gestores a partir do gestor proposto — se employeeId
    // aparecer no caminho, esta atribuição fecharia um ciclo (A → B → A).
    let cursor: string | null = gestorId;
    const visitados = new Set<string>();
    while (cursor) {
      if (cursor === employeeId) throw new BadRequestException('Essa alteração criaria um ciclo na hierarquia de gestores (A gerencia B que gerencia A).');
      if (visitados.has(cursor)) break;
      visitados.add(cursor);
      const atual: HrEmployee | null = await this.empRepo.findOne({ where: { id: cursor } });
      cursor = atual?.gestorResponsavelId ?? null;
    }
  }

  private async assertDepartamentoDoTenant(departamentoId: string | null | undefined, tenantId: string | null): Promise<void> {
    if (!departamentoId) return;
    const dep = await this.deptRepo.findOne({ where: { id: departamentoId } });
    if (!dep || (dep.tenantId ?? null) !== (tenantId ?? null)) {
      throw new BadRequestException('Departamento informado não pertence a esta operação.');
    }
  }

  private async assertFuncaoDoTenant(funcaoId: string | null | undefined, tenantId: string | null): Promise<void> {
    if (!funcaoId) return;
    const f = await this.funcaoRepo.findOne({ where: { id: funcaoId } });
    if (!f || (f.tenantId ?? null) !== (tenantId ?? null)) {
      throw new BadRequestException('Função informada não pertence a esta operação.');
    }
  }

  async createDepartment(tenantId: string | null, dto: CreateHrDepartmentDto, userId?: string): Promise<HrDepartment> {
    await this.assertGestorValido(dto.gestorResponsavelId, tenantId);
    const novo = await this.deptRepo.save(this.deptRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, userId, 'HR_DEPARTAMENTO_CRIACAO', novo.id);
    return novo;
  }

  async updateDepartment(id: string, dto: UpdateHrDepartmentDto, requester: RequestingUser): Promise<HrDepartment> {
    const atual = await this.deptRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Departamento não encontrado');
    assertTenantAccess(atual.tenantId, requester);
    if (dto.gestorResponsavelId !== undefined) await this.assertGestorValido(dto.gestorResponsavelId, atual.tenantId);
    await this.deptRepo.update(id, dto);
    await this.audit(atual.tenantId, requester.sub, 'HR_DEPARTAMENTO_EDICAO', id);
    return this.deptRepo.findOne({ where: { id } }) as Promise<HrDepartment>;
  }

  async removeDepartment(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.deptRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Departamento não encontrado');
    assertTenantAccess(atual.tenantId, requester);
    // GATE HR (achado — exclusão com dependências): apagar um departamento
    // ainda referenciado por funcionários/funções deixava departamentoId
    // "órfão" (uuid apontando pra nada) — Organograma/filtros quebravam
    // silenciosamente. Bloqueia com 409 em vez disso.
    const [funcionarios, funcoes] = await Promise.all([
      this.empRepo.count({ where: { departamentoId: id } }),
      this.funcaoRepo.count({ where: { departamentoId: id } }),
    ]);
    if (funcionarios > 0 || funcoes > 0) {
      throw new ConflictException(`Departamento não pode ser removido: ${funcionarios} funcionário(s) e ${funcoes} função(ões) ainda vinculados a ele.`);
    }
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
    await this.assertDepartamentoDoTenant(dto.departamentoId, tenantId);
    const novo = await this.funcaoRepo.save(this.funcaoRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, userId, 'HR_FUNCAO_CRIACAO', novo.id);
    return novo;
  }

  async updateFuncao(id: string, dto: UpdateHrFuncaoDto, requester: RequestingUser): Promise<HrFuncao> {
    const atual = await this.funcaoRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Função não encontrada');
    assertTenantAccess(atual.tenantId, requester);
    if (dto.departamentoId !== undefined) await this.assertDepartamentoDoTenant(dto.departamentoId, atual.tenantId);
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
    const funcionarios = await this.empRepo.count({ where: { funcaoId: id } });
    if (funcionarios > 0) {
      throw new ConflictException(`Função não pode ser removida: ${funcionarios} funcionário(s) ainda vinculado(s) a ela.`);
    }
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
  async createEmployee(tenantId: string | null, dto: CreateHrEmployeeDto, requester: RequestingUser): Promise<{ employee: HrEmployee; senhaGerada?: string }> {
    const actingUserId = requester.sub;
    // GATE HR (achados de invariante): departamento/função/gestor precisam
    // pertencer ao MESMO tenant desta contratação — antes, um id de outra
    // franquia (ou inventado) era aceito de cara.
    await Promise.all([
      this.assertDepartamentoDoTenant(dto.departamentoId, tenantId),
      this.assertFuncaoDoTenant(dto.funcaoId, tenantId),
      this.assertGestorValido(dto.gestorResponsavelId, tenantId),
    ]);

    let userId: string | null = null;
    let statusAcesso = HrStatusAcesso.INATIVO;
    let senhaGerada: string | undefined;
    const policy = await this.getPolicy(tenantId);

    if (dto.possuiAcesso) {
      if (!dto.emailAcesso || !dto.login || !dto.perfilAcesso) {
        throw new BadRequestException('E-mail de acesso, login e perfil de acesso são obrigatórios quando o funcionário possui acesso ao sistema.');
      }
      // GATE HR (achado — escalação de privilégio): o papel de quem está
      // cadastrando agora limita o perfil que pode ser concedido.
      const role = resolveRole(dto.perfilAcesso, tenantId, requester.role);
      if (dto.senhaManual?.trim()) {
        assertPasswordPolicy(dto.senhaManual.trim(), policy.politicaSenha);
        senhaGerada = dto.senhaManual.trim();
      } else {
        senhaGerada = gerarSenhaTemporaria();
      }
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
      // GATE HR (achado — "Forçar Troca de Senha no Primeiro Acesso" sem
      // efeito real): agora AuthService.login() intercepta de verdade.
      if (policy.forcarTrocaSenhaPrimeiroAcesso) await this.usersService.setMustChangePassword(userId, true);
      await this.enviarCredenciaisSePolitica(tenantId, dto.emailAcesso, dto.nome, dto.login, senhaGerada);
    }

    const { senhaManual: _senhaManual, ...campos } = dto;
    let novo: HrEmployee;
    try {
      novo = await this.empRepo.save(this.empRepo.create({ ...campos, tenantId, userId, statusAcesso } as unknown as Partial<HrEmployee>));
    } catch (err) {
      throw this.mapUniqueViolation(err);
    }
    await this.audit(tenantId, actingUserId, 'HR_FUNCIONARIO_CRIACAO', novo.id);
    if (userId) await this.audit(tenantId, actingUserId, 'HR_FUNCIONARIO_ACESSO_CRIADO', novo.id);

    return { employee: novo, senhaGerada };
  }

  // GATE HR (achado — invariante de unicidade): CPF/matrícula duplicados no
  // mesmo tenant não tinham nenhuma trava — a checagem real é o índice
  // único parcial da migration 1700000135000; aqui só traduz o erro 23505
  // do Postgres pra uma 409 legível em vez de vazar "internal server error".
  private mapUniqueViolation(err: unknown): Error {
    const pgErr = err as { code?: string; constraint?: string };
    if (pgErr?.code === '23505') {
      if (pgErr.constraint?.includes('cpf')) return new ConflictException('Já existe um funcionário com este CPF nesta operação.');
      if (pgErr.constraint?.includes('matricula')) return new ConflictException('Já existe um funcionário com esta matrícula nesta operação.');
      return new ConflictException('Registro duplicado.');
    }
    return err as Error;
  }

  async updateEmployee(id: string, dto: UpdateHrEmployeeDto, requester: RequestingUser): Promise<{ employee: HrEmployee; senhaGerada?: string }> {
    const atual = await this.getEmployee(id);
    assertTenantAccess(atual.tenantId, requester);
    const actingUserId = requester.sub;
    const permissoesAlteradas = dto.permissoes !== undefined && JSON.stringify(dto.permissoes) !== JSON.stringify(atual.permissoes);

    await Promise.all([
      dto.departamentoId !== undefined ? this.assertDepartamentoDoTenant(dto.departamentoId, atual.tenantId) : Promise.resolve(),
      dto.funcaoId !== undefined ? this.assertFuncaoDoTenant(dto.funcaoId, atual.tenantId) : Promise.resolve(),
      dto.gestorResponsavelId !== undefined ? this.assertGestorValido(dto.gestorResponsavelId, atual.tenantId, id) : Promise.resolve(),
    ]);

    let userId = atual.userId;
    let statusAcesso = atual.statusAcesso;
    let senhaGerada: string | undefined;
    const policy = await this.getPolicy(atual.tenantId);

    if (dto.possuiAcesso && !atual.userId) {
      // Concedendo acesso a um funcionário que ainda não tinha — cria o User agora.
      const emailAcesso = dto.emailAcesso;
      const login = dto.login;
      const perfilAcesso = dto.perfilAcesso;
      if (!emailAcesso || !login || !perfilAcesso) {
        throw new BadRequestException('E-mail de acesso, login e perfil de acesso são obrigatórios para conceder acesso ao sistema.');
      }
      // GATE HR (achado — escalação de privilégio): idem createEmployee.
      const role = resolveRole(perfilAcesso, atual.tenantId, requester.role);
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
      if (policy.forcarTrocaSenhaPrimeiroAcesso) await this.usersService.setMustChangePassword(userId, true);
      await this.enviarCredenciaisSePolitica(atual.tenantId, emailAcesso, dto.nome ?? atual.nome, login, senhaGerada);
    } else if (dto.possuiAcesso === false && atual.userId) {
      // Revogando acesso — desativa o User real, mas não apaga o histórico dele.
      await this.usersService.update(atual.userId, { status: UserStatus.INATIVO });
      statusAcesso = HrStatusAcesso.INATIVO;
    } else if (atual.userId && permissoesAlteradas) {
      // Sincroniza o snapshot de permissões no User real (mesmo mecanismo de
      // AdminCargo → User.permissoes) sem precisar de nenhuma outra mudança de acesso.
      await this.usersService.update(atual.userId, { permissoes: paraPermissoesUser(dto.permissoes) });
    }

    try {
      await this.empRepo.update(id, { ...dto, userId, statusAcesso } as unknown as Partial<HrEmployee>);
    } catch (err) {
      throw this.mapUniqueViolation(err);
    }
    await this.audit(atual.tenantId, actingUserId, 'HR_FUNCIONARIO_EDICAO', id);
    if (permissoesAlteradas) {
      await this.audit(atual.tenantId, actingUserId, 'HR_FUNCIONARIO_PERMISSOES_EDITADAS', id);
      // GATE HR — Configurações real enforcement ("Notificar Alterações de Permissões").
      if (policy.notificarAlteracoesPermissoes && atual.tenantId) {
        void this.notificarAdmins(atual.tenantId, 'Permissões alteradas', `As permissões de ${atual.nome} foram alteradas.`);
      }
    }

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
    // GATE HR — Configurações real enforcement ("Notificar Bloqueios").
    const policy = await this.getPolicy(atual.tenantId);
    if (policy.notificarBloqueios && atual.tenantId) {
      void this.notificarAdmins(atual.tenantId, 'Acesso bloqueado', `O acesso de ${atual.nome} foi bloqueado.`);
    }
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
    // GATE HR — Configurações real enforcement: senha resetada por um
    // terceiro é exatamente o caso "Forçar Troca de Senha no Primeiro Acesso".
    const policy = await this.getPolicy(atual.tenantId);
    if (policy.forcarTrocaSenhaPrimeiroAcesso) await this.usersService.setMustChangePassword(atual.userId, true);
    await this.empRepo.update(id, { statusAcesso: HrStatusAcesso.AGUARDANDO_PRIMEIRO_ACESSO });
    await this.enviarCredenciaisSePolitica(atual.tenantId, atual.emailAcesso ?? atual.email, atual.nome, atual.login ?? '', senha);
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
    const policy = await this.getPolicy(atual.tenantId);
    if (policy.forcarTrocaSenhaPrimeiroAcesso) await this.usersService.setMustChangePassword(atual.userId, true);
    await this.enviarCredenciaisSePolitica(atual.tenantId, atual.emailAcesso ?? atual.email, atual.nome, atual.login ?? '', senha);
    await this.audit(atual.tenantId, requester.sub, 'HR_FUNCIONARIO_CREDENCIAIS_REENVIADAS', id);
    return { employee: await this.getEmployee(id), senhaGerada: senha };
  }
}
