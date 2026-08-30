import { Injectable, UnauthorizedException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { UsersService } from '../users/users.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { EmailService } from '../email/email.service';
import { MfaService } from './mfa.service';
import { LoginThrottleService } from './login-throttle.service';
import { UserStatus } from '../users/entities/user.entity';
import { TenantStatus } from '../tenants/entities/tenant.entity';
import { hashPassword, verifyPassword, isBcryptHash } from '../common/utils/password.util';
import { TenantsService } from '../tenants/tenants.service';
import { SiemService } from '../siem/siem.service';
import { SiemAction } from '../siem/entities/siem-event.entity';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
    private readonly mfaService: MfaService,
    private readonly tenantsService: TenantsService,
    private readonly siemService: SiemService,
    private readonly loginThrottle: LoginThrottleService,
  ) {}

  async validateUser(email: string, password: string, ip?: string, userAgent?: string) {
    // TD-M06: bloqueio progressivo por tentativas falhas (por e-mail).
    await this.loginThrottle.assertNaoBloqueado(email);

    const user = await this.usersService.findByEmail(email);
    if (!user) { await this.registrarFalhaLogin(email, undefined, ip, userAgent); return null; }
    const isValid = await verifyPassword(user.passwordHash, password);
    if (!isValid) { await this.registrarFalhaLogin(email, user.tenantId, ip, userAgent); return null; }

    await this.loginThrottle.registrarSucesso(email);

    // Migração transparente: hash antigo em bcrypt vira Argon2id no primeiro
    // login bem-sucedido, sem exigir troca de senha (doc/SECURITY_ARCHITECTURE.md §6).
    if (isBcryptHash(user.passwordHash)) {
      const newHash = await hashPassword(password);
      await this.usersService.updatePasswordHash(user.id, newHash);
    }

    return user;
  }

  // TD-M06: registra a falha, emite LOGIN_FAILED sempre e SUSPICIOUS_ACTIVITY
  // quando esta falha disparou um degrau de bloqueio.
  private async registrarFalhaLogin(email: string, tenantId?: string | null, ip?: string, userAgent?: string): Promise<void> {
    const lockMs = await this.loginThrottle.registrarFalha(email);
    void this.siemService.emit({
      tenantId: tenantId ?? undefined, action: SiemAction.LOGIN_FAILED, ip, userAgent,
      metadata: { email, ...(lockMs ? { accountLocked: true, lockMinutes: Math.round(lockMs / 60000) } : {}) },
    });
    if (lockMs) {
      void this.siemService.emit({
        tenantId: tenantId ?? undefined, action: SiemAction.SUSPICIOUS_ACTIVITY, ip, userAgent,
        metadata: { reason: 'ACCOUNT_LOCKED_BRUTE_FORCE', email, lockMinutes: Math.round(lockMs / 60000) },
      });
    }
  }

  async login(user: any, ip?: string, userAgent?: string) {
    // Bloqueio/inatividade de conta (ex.: "Bloquear Acesso" no módulo de Recursos
    // Humanos) precisa impedir login de verdade — antes desta checagem, User.status
    // era gravado mas nunca lido no fluxo de autenticação, então bloquear alguém
    // não tinha efeito nenhum na prática.
    if (user.status === UserStatus.BLOQUEADO) throw new ForbiddenException('Sua conta está bloqueada. Fale com o administrador.');
    if (user.status === UserStatus.INATIVO) throw new ForbiddenException('Sua conta está inativa.');

    // P5 (hardening): mesma lacuna do achado acima, só que no nível da franquia
    // — TenantsService.suspend()/block() gravavam tenant.status no banco, mas
    // nada no login olhava pra esse campo. Um usuário de uma franquia suspensa
    // por inadimplência/fraude continuava logando e operando normalmente.
    // MASTER_ADMIN/SUPER_ADMIN/papéis funcionais globais não têm tenantId —
    // bypass intencional, igual ao resto do sistema.
    if (user.tenantId) {
      const tenant = await this.tenantsService.findOne(user.tenantId);
      if (tenant.status === TenantStatus.SUSPENSO || tenant.status === TenantStatus.BLOQUEADO || tenant.status === TenantStatus.ENCERRADO) {
        throw new ForbiddenException('A operação (franquia) deste usuário está suspensa ou bloqueada. Fale com a Matriz.');
      }
    }

    // RN-SEC-005: se MFA ativo, exige código TOTP antes de emitir tokens
    if (user.mfaEnabled) {
      const tempToken = await this.jwtService.signAsync(
        { sub: user.id, type: 'mfa-pending' },
        { secret: this.configService.get('JWT_SECRET'), expiresIn: '5m' },
      );
      return { mfaRequired: true, tempToken };
    }

    // RN-SEC-005: perfis que exigem MFA (doc/SECURITY.md §5, doc/PERMISSIONS.md
    // §24 — MASTER_ADMIN/SUPER_ADMIN/FINANCIAL_ADMIN) não recebem tokens finais
    // enquanto não configurarem o MFA. O tempToken aqui só é aceito por
    // mfaSetupStart/mfaSetupComplete — não passa no JwtAuthGuard normal porque
    // o payload não tem `role`/`tenantId`, então qualquer endpoint restrito por
    // @Roles() rejeita, e o front nunca chega a montar uma sessão com ele.
    if (this.mfaService.isMfaRequired(user.role)) {
      const tempToken = await this.jwtService.signAsync(
        { sub: user.id, type: 'mfa-setup-required' },
        { secret: this.configService.get('JWT_SECRET'), expiresIn: '15m' },
      );
      return { mfaSetupRequired: true, tempToken };
    }

    const tokens = await this.getTokens(user.id, user.email, user.role, user.tenantId);
    await this.usersService.updateRefreshToken(user.id, tokens.refresh_token);
    await this.usersService.updateLastLogin(user.id);
    void this.siemService.emit({ tenantId: user.tenantId, userId: user.id, action: SiemAction.LOGIN_SUCCESS, ip, userAgent });
    const userData = await this.usersService.findOne(user.id);
    return { ...tokens, user: userData };
  }

  // Validar código MFA e trocar tempToken pelos tokens definitivos
  async loginWithMfa(tempToken: string, mfaCode: string, ip?: string, userAgent?: string) {
    const payload = await this.verifyTempToken(tempToken, 'mfa-pending');

    // TD-M06: lockout progressivo também na etapa de MFA — usa uma chave
    // separada (prefixo mfa:) para não misturar com a contagem de senha.
    const chaveMfa = `mfa:${payload.sub}`;
    await this.loginThrottle.assertNaoBloqueado(chaveMfa);

    const valid = await this.mfaService.validateCode(payload.sub, mfaCode);
    if (!valid) {
      const lockMs = await this.loginThrottle.registrarFalha(chaveMfa);
      void this.siemService.emit({
        userId: payload.sub, action: SiemAction.MFA_FAILED, ip, userAgent,
        metadata: lockMs ? { accountLocked: true, lockMinutes: Math.round(lockMs / 60000) } : undefined,
      });
      if (lockMs) {
        void this.siemService.emit({
          userId: payload.sub, action: SiemAction.SUSPICIOUS_ACTIVITY, ip, userAgent,
          metadata: { reason: 'MFA_LOCKED_BRUTE_FORCE', lockMinutes: Math.round(lockMs / 60000) },
        });
      }
      throw new UnauthorizedException('Código MFA inválido');
    }
    await this.loginThrottle.registrarSucesso(chaveMfa);

    const user = await this.usersService.findOne(payload.sub);
    const tokens = await this.getTokens(user.id, user.email, user.role, (user as any).tenantId);
    await this.usersService.updateRefreshToken(user.id, tokens.refresh_token);
    await this.usersService.updateLastLogin(user.id);
    void this.siemService.emit({ tenantId: (user as any).tenantId, userId: user.id, action: SiemAction.MFA_SUCCESS, ip, userAgent });
    return { ...tokens, user };
  }

  // RN-SEC-005: início do setup obrigatório de MFA — troca o tempToken emitido
  // por login() (quando o perfil exige MFA e ainda não configurou) por um QR
  // code novo. Não emite nenhum token de sessão ainda.
  async mfaSetupStart(tempToken: string) {
    const payload = await this.verifyTempToken(tempToken, 'mfa-setup-required');
    return this.mfaService.generateSecret(payload.sub);
  }

  // RN-SEC-005: confirma o código do app autenticador, ativa o MFA de verdade
  // (mfaEnabled=true) e só então emite os tokens finais — é o único jeito de
  // um perfil MFA-obrigatório completar o primeiro login.
  async mfaSetupComplete(tempToken: string, code: string, ip?: string, userAgent?: string) {
    const payload = await this.verifyTempToken(tempToken, 'mfa-setup-required');
    await this.mfaService.verifyAndEnable(payload.sub, code);

    const user = await this.usersService.findOne(payload.sub);
    const tokens = await this.getTokens(user.id, user.email, user.role, (user as any).tenantId);
    await this.usersService.updateRefreshToken(user.id, tokens.refresh_token);
    await this.usersService.updateLastLogin(user.id);
    void this.siemService.emit({ tenantId: (user as any).tenantId, userId: user.id, action: SiemAction.LOGIN_SUCCESS, ip, userAgent, metadata: { mfaSetup: true } });
    return { ...tokens, user };
  }

  private async verifyTempToken(tempToken: string, expectedType: string): Promise<{ sub: string; type: string }> {
    let payload: any;
    try {
      payload = await this.jwtService.verifyAsync(tempToken, {
        secret: this.configService.get('JWT_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Token temporário inválido ou expirado');
    }
    if (payload.type !== expectedType) throw new UnauthorizedException('Token inválido');
    return payload;
  }

  async refresh(userId: string, refreshToken: string) {
    const user = await this.usersService.findByEmail(
      (await this.usersService.findOne(userId)).email,
    );
    if (!user?.refreshToken) throw new UnauthorizedException('Acesso negado');
    const matches = await bcrypt.compare(refreshToken, user.refreshToken);
    if (!matches) throw new UnauthorizedException('Refresh token inválido');
    const tokens = await this.getTokens(user.id, user.email, user.role, user.tenantId);
    await this.usersService.updateRefreshToken(user.id, tokens.refresh_token);
    return tokens;
  }

  async logout(userId: string, ip?: string, userAgent?: string) {
    await this.usersService.updateRefreshToken(userId, null);
    void this.siemService.emit({ userId, action: SiemAction.LOGOUT, ip, userAgent });
    return { success: true, message: 'Sessão encerrada com sucesso' };
  }

  // A Sidebar do painel precisa saber quais módulos a franquia habilitou no wizard
  // (Tenant.enabledModules) pra não exibir botões que o backend vai rejeitar com 403
  // (ModuleAccessGuard) — sem isso, um TENANT_ADMIN via clicáveis pra módulos que a
  // própria franquia nunca contratou. MASTER_ADMIN/SUPER_ADMIN não têm tenantId (RN:
  // bypass global), então tenantEnabledModules fica undefined = Sidebar mostra tudo.
  async me(userId: string) {
    const user = await this.usersService.findOne(userId);
    if (!user.tenantId) return user;
    const tenant = await this.tenantsService.findOne(user.tenantId);
    return { ...user, tenantEnabledModules: tenant.enabledModules };
  }

  async changePassword(userId: string, dto: ChangePasswordDto, ip?: string, userAgent?: string) {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('As senhas não coincidem');
    }
    const user = await this.usersService.findByEmail(
      (await this.usersService.findOne(userId)).email,
    );
    const isValid = await verifyPassword(user.passwordHash, dto.currentPassword);
    if (!isValid) throw new BadRequestException('Senha atual incorreta');
    const hash = await hashPassword(dto.newPassword);
    await this.usersService.updatePasswordHash(userId, hash);
    // BR-BIO-005: trocar a senha desativa a biometria — vale para qualquer
    // cliente que chame esta rota (Painel Master ou mobile), não só o app.
    await this.usersService.setBiometricEnabled(userId, false);
    // TD-M05: trocar a senha revoga o refresh token — um atacante que tinha a
    // sessão não continua renovando por 7 dias depois da vítima recuperar a conta.
    await this.usersService.updateRefreshToken(userId, null);
    void this.siemService.emit({ tenantId: (user as any).tenantId, userId, action: SiemAction.PASSWORD_CHANGED, ip, userAgent });
    return { success: true, message: 'Senha alterada com sucesso' };
  }

  // Confirmação de Identidade — "Excluir Conta" (app motorista, fallback sem
  // biometria, BR-DEL-002). Checagem pura, sem efeito colateral (não muda
  // senha nem token) — mesma verificação já usada em changePassword/
  // mfaService.disable, só sem a parte que altera algo.
  async verifyCurrentPassword(userId: string, password: string): Promise<boolean> {
    const user = await this.usersService.findByEmail(
      (await this.usersService.findOne(userId)).email,
    );
    return verifyPassword(user.passwordHash, password);
  }

  // BR-BIO-001/002: só chega aqui quem já tem uma sessão JWT válida (rota
  // atrás de JwtAuthGuard) — biometria nunca substitui o login tradicional,
  // só evita repeti-lo enquanto a sessão continuar válida.
  async enableBiometric(userId: string, deviceId: string, ip?: string, userAgent?: string, deviceModel?: string, platform?: string) {
    await this.usersService.setBiometricEnabled(userId, true, deviceId);
    void this.siemService.emit({ userId, action: SiemAction.BIOMETRIC_ENABLED, ip, userAgent, metadata: { deviceId, deviceModel, platform } });
    return { success: true, message: 'Biometria ativada com sucesso' };
  }

  async disableBiometric(userId: string, ip?: string, userAgent?: string) {
    await this.usersService.setBiometricEnabled(userId, false);
    void this.siemService.emit({ userId, action: SiemAction.BIOMETRIC_DISABLED, ip, userAgent });
    return { success: true, message: 'Biometria desativada com sucesso' };
  }

  // BR-BIO-007: só aceita o login biométrico se o aparelho bater com o
  // último registrado em enableBiometric — outro aparelho, mesmo com o
  // access_token restaurado, sempre cai em login completo por email/senha.
  async biometricLogin(userId: string, deviceId: string, ip?: string, userAgent?: string) {
    const user = await this.usersService.findOne(userId);
    if (!user.biometricEnabled) {
      void this.siemService.emit({ userId, action: SiemAction.BIOMETRIC_LOGIN_FAILED, ip, userAgent, metadata: { reason: 'not_enabled' } });
      throw new ForbiddenException('Biometria não está ativada para esta conta.');
    }
    if (user.lastDeviceId && user.lastDeviceId !== deviceId) {
      void this.siemService.emit({ userId, action: SiemAction.BIOMETRIC_DEVICE_MISMATCH, ip, userAgent, metadata: { deviceId, expected: user.lastDeviceId } });
      throw new ForbiddenException('Novo dispositivo detectado. Faça login com email e senha.');
    }
    await this.usersService.registerBiometricLogin(userId, deviceId);
    void this.siemService.emit({ tenantId: (user as any).tenantId, userId, action: SiemAction.BIOMETRIC_LOGIN_SUCCESS, ip, userAgent, metadata: { deviceId } });
    return this.usersService.findOne(userId);
  }

  async forgotPassword(email: string): Promise<{ success: boolean; message: string }> {
    const user = await this.usersService.findByEmail(email);
    // Resposta genérica independente de o e-mail existir (segurança contra enumeração)
    if (!user) return { success: true, message: 'Se o e-mail existir, você receberá um link de redefinição.' };

    const token   = randomBytes(32).toString('hex');
    const expiry  = new Date(Date.now() + 60 * 60 * 1000); // 1 hora
    await this.usersService.storeResetToken(user.id, token, expiry);

    const resetUrl = `${this.configService.get('FRONTEND_URL', 'http://localhost:3000')}/reset-password?token=${token}`;
    void this.emailService.resetSenha(user.email, user.name, resetUrl);

    return { success: true, message: 'Se o e-mail existir, você receberá um link de redefinição.' };
  }

  async resetPassword(token: string, newPassword: string, ip?: string, userAgent?: string): Promise<{ success: boolean; message: string }> {
    if (!token || !newPassword) throw new BadRequestException('Token e nova senha são obrigatórios');

    const user = await this.usersService.findByResetToken(token);
    if (!user) throw new BadRequestException('Token inválido ou expirado');
    if (!user.resetPasswordExpiry || user.resetPasswordExpiry < new Date()) {
      await this.usersService.clearResetToken(user.id);
      throw new BadRequestException('Token expirado. Solicite um novo link.');
    }

    const hash = await hashPassword(newPassword);
    await this.usersService.updatePasswordHash(user.id, hash);
    await this.usersService.clearResetToken(user.id);
    // TD-M05: reset de senha revoga sessões e desativa biometria — cenário
    // clássico de recuperação de conta comprometida.
    await this.usersService.updateRefreshToken(user.id, null);
    await this.usersService.setBiometricEnabled(user.id, false);
    void this.siemService.emit({ tenantId: (user as any).tenantId, userId: user.id, action: SiemAction.PASSWORD_RESET, ip, userAgent });
    return { success: true, message: 'Senha redefinida com sucesso.' };
  }

  // Central de Segurança (app mobile) — BR-SEC-006/009/010. Não cria
  // estrutura nova: só lê o siem_events que já existe (login/logout/MFA/
  // biometria/senha já são gravados ali por este mesmo AuthService), auto-
  // escopado pelo próprio usuário logado.
  async getMyAccessHistory(userId: string, page = 1, limit = 20) {
    return this.siemService.findByUser(userId, page, limit);
  }

  async getMyDevices(userId: string) {
    const user = await this.usersService.findOne(userId);
    const devices = await this.siemService.findDevicesByUser(userId);
    return devices.map((d) => ({
      ...d,
      isCurrentBiometricDevice: user.biometricEnabled && user.lastDeviceId === d.deviceId,
    }));
  }

  // BR-SEC-008: arquitetura atual tem um único refresh_token válido por
  // usuário (updateRefreshToken sobrescreve, nunca soma) — não existe uma
  // tabela de sessões por dispositivo. "Encerrar todas as sessões" é,
  // portanto, revogar esse único token: derruba de fato todos os
  // aparelhos, incluindo o atual (o app chamador deve deslogar localmente
  // em seguida). Reaproveita updateRefreshToken já usado por logout().
  async logoutAllDevices(userId: string, ip?: string, userAgent?: string) {
    await this.usersService.updateRefreshToken(userId, null);
    void this.siemService.emit({ userId, action: SiemAction.LOGOUT, ip, userAgent, metadata: { scope: 'all_devices' } });
    return { success: true, message: 'Todas as sessões foram encerradas' };
  }

  // Chamado pelo autocadastro do motorista (DriverRegistrationService), logo
  // após criar o User real — emite sessão sem passar pelo fluxo de login()
  // (não há MFA/senha bloqueada a checar para uma conta recém-criada).
  async issueTokensForUser(user: { id: string; email: string; role: string; tenantId?: string | null }) {
    const tokens = await this.getTokens(user.id, user.email, user.role, user.tenantId ?? undefined);
    await this.usersService.updateRefreshToken(user.id, tokens.refresh_token);
    await this.usersService.updateLastLogin(user.id);
    return tokens;
  }

  private async getTokens(userId: string, email: string, role: string, tenantId?: string) {
    const payload = { sub: userId, email, role, tenantId };
    const [access_token, refresh_token] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.configService.get('JWT_SECRET'),
        expiresIn: this.configService.get('JWT_EXPIRES_IN', '15m'),
      }),
      this.jwtService.signAsync(payload, {
        secret: this.configService.get('JWT_REFRESH_SECRET'),
        expiresIn: this.configService.get('JWT_REFRESH_EXPIRES_IN', '7d'),
      }),
    ]);
    return { access_token, refresh_token };
  }
}
