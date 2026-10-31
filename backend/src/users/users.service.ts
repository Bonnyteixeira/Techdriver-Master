import { ForbiddenException, Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash, timingSafeEqual } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { hashPassword } from '../common/utils/password.util';
import { User, UserStatus } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { Role } from '../roles/roles.enum';
import { EmailService } from '../email/email.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

// TD-A12 (Remediação Go-Live): quem disparou a ação administrativa sobre o
// usuário — threadado do controller (@CurrentUser) até aqui para a trilha de
// auditoria. Antes, criar/editar/remover usuário (inclusive mudança de papel)
// não deixava NENHUM rastro em audit_logs.
export interface AtorAdmin {
  sub?: string;
  role?: Role | string;
  tenantId?: string | null;
  ip?: string;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private auditar(action: string, alvo: Partial<User> & { id: string }, ator?: AtorAdmin, metadata?: Record<string, unknown>): void {
    void this.auditLogs.log({
      tenantId: alvo.tenantId ?? undefined,
      userId: ator?.sub,
      action,
      resource: 'users',
      resourceId: alvo.id,
      ip: ator?.ip,
      metadata: { alvoEmail: alvo.email, alvoRole: alvo.role, ...metadata },
    }).catch(() => undefined);
  }

  // Lookup em lote (não lança se algum id não existir) — usado por módulos que
  // resolvem dados de um User por referência sem denormalizar (ex.: Recursos
  // Humanos, que exibe o último acesso real do login vinculado a um funcionário).
  async findByIds(ids: string[]): Promise<User[]> {
    if (ids.length === 0) return [];
    return this.usersRepository.createQueryBuilder('user').where('user.id IN (:...ids)', { ids: [...new Set(ids)] }).getMany();
  }

  // Invalida a sessão de toda a franquia de uma vez (P5 — hardening): chamado
  // por TenantsService.suspend()/block(). Sem isso, "bloquear uma franquia"
  // só impedia login NOVO — quem já tinha um refresh token válido continuava
  // renovando a sessão indefinidamente até decidir deslogar sozinho.
  async invalidateRefreshTokensByTenant(tenantId: string): Promise<void> {
    await this.usersRepository
      .createQueryBuilder()
      .update(User)
      .set({ refreshToken: null as any })
      .where('tenant_id = :tenantId', { tenantId })
      .execute();
  }

  async findAll(tenantId?: string, role?: Role, page = 1, limit = 20) {
    const query = this.usersRepository.createQueryBuilder('user').where('user.deleted_at IS NULL');
    if (tenantId) query.andWhere('user.tenant_id = :tenantId', { tenantId });
    if (role) query.andWhere('user.role = :role', { role });
    query.select(['user.id', 'user.name', 'user.email', 'user.phone', 'user.role', 'user.status', 'user.tenantId', 'user.lastLoginAt', 'user.mfaEnabled', 'user.cargoId', 'user.createdAt']);
    const total = await query.getCount();
    const data = await query.skip((page - 1) * limit).take(limit).orderBy('user.created_at', 'DESC').getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // biometricEnabled/lastDeviceId/lastBiometricLoginAt faltavam nesta lista:
  // AuthService.biometricLogin lia biometricEnabled=undefined e respondia 403
  // "não está ativada" para toda conta, e getMyDevices nunca marcava o aparelho.
  async findOne(id: string): Promise<User> {
    const user = await this.usersRepository.findOne({
      where: { id },
      select: { id: true, name: true, email: true, phone: true, role: true, status: true, tenantId: true, lastLoginAt: true, mfaEnabled: true, cargoId: true, permissoes: true, createdAt: true, updatedAt: true, tokenVersion: true, mustChangePassword: true, biometricEnabled: true, lastDeviceId: true, lastBiometricLoginAt: true, avatarAtualizadoEm: true },
    });
    if (!user) throw new NotFoundException('Usuário não encontrado');
    return user;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.usersRepository
      .createQueryBuilder('user')
      .addSelect(['user.passwordHash', 'user.refreshToken'])
      .where('user.email = :email', { email })
      .andWhere('user.deleted_at IS NULL')
      .getOne();
  }

  // Achado real (Auditoria Enterprise Platinum): o próprio TD-A12 já marcava
  // troca de papel como "vetor de escalação de privilégio" e adicionou a
  // trilha de auditoria, mas nunca chegou a restringir QUEM pode atribuir
  // MASTER_ADMIN — reproduzido ao vivo, um SUPER_ADMIN criava (ou promovia)
  // livremente uma conta MASTER_ADMIN, apesar de só MASTER_ADMIN poder
  // excluir usuário (@Roles(Role.MASTER_ADMIN) no DELETE) — a mesma
  // assimetria que o código já reconhece como hierarquia real, só que só
  // aplicada num sentido.
  private validarAtribuicaoDeRole(roleAlvo: Role | undefined, ator?: AtorAdmin): void {
    if (roleAlvo === Role.MASTER_ADMIN && ator?.role !== Role.MASTER_ADMIN) {
      throw new ForbiddenException('Somente um Admin Master pode conceder o papel de Admin Master.');
    }
  }

  async create(dto: CreateUserDto, ator?: AtorAdmin): Promise<User> {
    this.validarAtribuicaoDeRole(dto.role, ator);
    const existing = await this.usersRepository.findOne({ where: { email: dto.email } });
    if (existing) throw new ConflictException('E-mail já cadastrado');
    const passwordHash = await hashPassword(dto.password);
    const { sendWelcomeEmail, ...campos } = dto;
    const user = this.usersRepository.create({ ...campos, passwordHash });
    const saved = await this.usersRepository.save(user);
    this.auditar('USER_CREATED', saved, ator, { role: saved.role, status: saved.status });

    // Ex.: administrador de franquia recém-criado pelo wizard — credenciais nunca
    // ficam só na tela do Master, o próprio dono da franquia recebe por e-mail
    // (mesmo template/fluxo de HR/Contabilidade, RN de provisionamento de acesso).
    if (sendWelcomeEmail) {
      const loginUrl = `${this.configService.get('FRONTEND_URL', 'http://localhost:3000')}/login`;
      void this.emailService.credenciaisFuncionario(dto.email, dto.name, dto.email, dto.password, loginUrl);
    }

    // Achado real (Auditoria Enterprise Platinum): .save() devolve o mesmo
    // objeto em memória, ignorando `select: false` da entidade (isso só vale
    // pra find/findOne) — passwordHash já era removido manualmente, mas
    // mfaSecret/refreshToken/resetPasswordToken/resetPasswordExpiry não eram
    // (sempre null na criação hoje, mas inconsistente com o próprio padrão
    // já usado aqui — sem essa remoção, qualquer campo que passe a ser
    // preenchido na criação no futuro vazaria na resposta).
    delete saved.passwordHash;
    delete (saved as Partial<User>).mfaSecret;
    delete (saved as Partial<User>).refreshToken;
    delete (saved as Partial<User>).resetPasswordToken;
    delete (saved as Partial<User>).resetPasswordExpiry;
    return saved;
  }

  async update(id: string, dto: UpdateUserDto, ator?: AtorAdmin): Promise<User> {
    const antes = await this.findOne(id);
    // Só valida numa promoção de verdade (role mudando PRA MASTER_ADMIN) —
    // o formulário de edição sempre reenvia o role atual mesmo sem alterá-lo,
    // então bloquear em cima do valor bruto do DTO impediria um SUPER_ADMIN
    // de editar qualquer outro campo (telefone, status) de uma conta que já
    // era MASTER_ADMIN antes da edição.
    if (dto.role !== antes.role) this.validarAtribuicaoDeRole(dto.role, ator);
    await this.usersRepository.update(id, dto);
    const depois = await this.findOne(id);

    // TD-A12: destaca mudança de papel/status/tenant — o vetor de escalação de
    // privilégio que o CLAUDE.md marca como endurecido, agora com trilha.
    const diff: Record<string, { de: unknown; para: unknown }> = {};
    for (const campo of ['role', 'status', 'tenantId'] as const) {
      if (dto[campo] !== undefined && antes[campo] !== depois[campo]) {
        diff[campo] = { de: antes[campo], para: depois[campo] };
      }
    }
    const action = diff.role ? 'USER_ROLE_CHANGED' : diff.status ? 'USER_STATUS_CHANGED' : 'USER_UPDATED';
    this.auditar(action, depois, ator, { camposAlterados: Object.keys(dto), diff });
    return depois;
  }

  async softDelete(id: string, ator?: AtorAdmin): Promise<void> {
    const alvo = await this.findOne(id);
    await this.usersRepository.softDelete(id);
    this.auditar('USER_DELETED', alvo, ator, { role: alvo.role });
  }

  // Achado real (2026-09-25): o refresh era guardado como bcrypt(token), e o
  // bcrypt só usa os PRIMEIROS 72 BYTES. Dois refresh JWT do mesmo usuário têm
  // cabeçalho e início do payload (`sub`) idênticos nesses 72 bytes — qualquer
  // refresh antigo ainda não expirado conferia com o hash do atual, então a
  // rotação não invalidava nada. Agora: SHA-256 do token inteiro (token de
  // alta entropia — mesma regra do ADR-0003) com comparação em tempo
  // constante. Hash antigo (bcrypt) não é mais aceito: quem tinha sessão
  // aberta faz login uma vez de novo.
  hashRefreshToken(refreshToken: string): string {
    return `sha256:${createHash('sha256').update(refreshToken).digest('hex')}`;
  }

  refreshTokenConfere(refreshToken: string, armazenado: string | null | undefined): boolean {
    if (!armazenado?.startsWith('sha256:')) return false;
    const a = Buffer.from(this.hashRefreshToken(refreshToken));
    const b = Buffer.from(armazenado);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  async updateRefreshToken(id: string, refreshToken: string | null): Promise<void> {
    await this.usersRepository.update(id, { refreshToken: refreshToken ? this.hashRefreshToken(refreshToken) : null });
  }

  async updateLastLogin(id: string): Promise<void> {
    await this.usersRepository.update(id, { lastLoginAt: new Date() });
  }

  async updateStatus(id: string, status: UserStatus): Promise<User> {
    await this.usersRepository.update(id, { status });
    return this.findOne(id);
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.usersRepository.update(id, { passwordHash });
  }

  // GATE HR — Configurações real enforcement. Campos sensíveis o bastante pra
  // terem método dedicado (mesmo padrão de updatePasswordHash/updateStatus),
  // nunca expostos via UpdateUserDto/PATCH genérico.
  async setMustChangePassword(id: string, value: boolean): Promise<void> {
    await this.usersRepository.update(id, { mustChangePassword: value });
  }

  // Bumpa e devolve o novo valor — usado quando o tenant desliga "Permitir
  // Múltiplos Logins": o login corrente embarca esta versão no JWT, e todo
  // token com versão anterior passa a ser rejeitado por JwtStrategy.
  async bumpTokenVersion(id: string): Promise<number> {
    await this.usersRepository.increment({ id }, 'tokenVersion', 1);
    const atual = await this.usersRepository.findOne({ where: { id }, select: { id: true, tokenVersion: true } });
    return atual?.tokenVersion ?? 0;
  }

  // Self-service (BR-LANG-001/002/003) — validação de que o código é um
  // idioma ativo de verdade fica no controller (LanguagesService), aqui é só
  // persistência.
  async updatePreferredLanguage(id: string, language: string): Promise<User> {
    await this.usersRepository.update(id, { preferredLanguage: language });
    return this.findOne(id);
  }

  // Self-service (BR-THEME-001/005) — validação de que o valor é um
  // ThemeMode válido fica no DTO (UpdateMyThemeDto/@IsIn), aqui é só
  // persistência, mesmo padrão de updatePreferredLanguage acima.
  async updatePreferredTheme(id: string, theme: string): Promise<User> {
    await this.usersRepository.update(id, { preferredTheme: theme });
    return this.findOne(id);
  }

  // Self-service (BR-SOUND-001/003/004) — som/volume/vibração são salvos
  // juntos num único PATCH (a tela não tem botão "Salvar": cada mudança já
  // dispara isto). Validação de valores permitidos fica no DTO (@IsIn/@Min/@Max).
  async updateNotificationPreferences(
    id: string,
    prefs: { notificationSoundId: string; notificationVolume: number; vibrationMode: string; newRideSoundId: string; notificationRepeatMode: string },
  ): Promise<User> {
    await this.usersRepository.update(id, prefs);
    return this.findOne(id);
  }

  // Ativar sempre grava o deviceId (aparelho autorizado); desativar limpa
  // lastDeviceId junto — reativar depois conta como um "novo" registro de
  // aparelho, nunca reaproveita um valor antigo de uma desativação anterior.
  // O hash do segredo biométrico segue a mesma regra: desativar sempre o
  // zera, então trocar/redefinir senha invalida o login biométrico da tela
  // de Login em todo aparelho.
  async setBiometricEnabled(id: string, enabled: boolean, deviceId?: string | null, secretHash?: string | null): Promise<void> {
    await this.usersRepository.update(id, {
      biometricEnabled: enabled,
      lastDeviceId: enabled ? (deviceId ?? null) : null,
      biometricSecretHash: enabled ? (secretHash ?? null) : null,
    });
  }

  // Única leitura do hash (coluna select:false) — usada só pelo login
  // biométrico da tela de Login. null para usuário inexistente ou excluído.
  async findBiometricCredential(id: string): Promise<Pick<User, 'id' | 'biometricEnabled' | 'lastDeviceId' | 'biometricSecretHash'> | null> {
    return this.usersRepository
      .createQueryBuilder('user')
      .select(['user.id', 'user.biometricEnabled', 'user.lastDeviceId'])
      .addSelect('user.biometricSecretHash')
      .where('user.id = :id', { id })
      .andWhere('user.deleted_at IS NULL')
      .getOne();
  }

  async registerBiometricLogin(id: string, deviceId: string): Promise<void> {
    await this.usersRepository.update(id, { lastBiometricLoginAt: new Date(), lastDeviceId: deviceId });
  }

  // Auditoria de Segurança (Identity/Access/Governance, 2026-09): o token cru
  // (randomBytes(32) — 256 bits de entropia, gerado por AuthService.forgotPassword)
  // NUNCA é gravado no banco — só o SHA-256 dele. Mesmo padrão já usado pelo
  // convite B2B da Contabilidade (accounting-b2b.service.ts, tokenHash via
  // sha256). Sem isso, um vazamento/dump do Postgres (backup mal protegido,
  // réplica de leitura mal configurada, SQL injection em outro módulo) dava a
  // quem lesse a tabela `users` um token de reset de senha válido e PRONTO PRA
  // USO — sem precisar quebrar hash nenhum — para qualquer conta com um reset
  // pendente (janela de 1h), inclusive MASTER_ADMIN. A senha em si já é
  // hasheada (Argon2id/bcrypt); o token que a substitui temporariamente não
  // pode ficar em texto puro pelo mesmo motivo. O e-mail continua recebendo o
  // token CRU (é ele que precisa ir na URL) — só o armazenamento muda.
  private hashResetToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  async storeResetToken(id: string, token: string, expiry: Date): Promise<void> {
    await this.usersRepository.update(id, { resetPasswordToken: this.hashResetToken(token), resetPasswordExpiry: expiry });
  }

  async findByResetToken(token: string): Promise<User | null> {
    return this.usersRepository
      .createQueryBuilder('user')
      .addSelect(['user.resetPasswordToken', 'user.resetPasswordExpiry'])
      .where('user.reset_password_token = :token', { token: this.hashResetToken(token) })
      .andWhere('user.deleted_at IS NULL')
      .getOne();
  }

  async clearResetToken(id: string): Promise<void> {
    await this.usersRepository.update(id, { resetPasswordToken: null, resetPasswordExpiry: null });
  }
}
