import { Injectable, UnauthorizedException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { UsersService } from '../users/users.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { EmailService } from '../email/email.service';
import { MfaService } from './mfa.service';
import { UserStatus } from '../users/entities/user.entity';
import { hashPassword, verifyPassword, isBcryptHash } from '../common/utils/password.util';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
    private readonly mfaService: MfaService,
  ) {}

  async validateUser(email: string, password: string) {
    const user = await this.usersService.findByEmail(email);
    if (!user) return null;
    const isValid = await verifyPassword(user.passwordHash, password);
    if (!isValid) return null;

    // Migração transparente: hash antigo em bcrypt vira Argon2id no primeiro
    // login bem-sucedido, sem exigir troca de senha (doc/SECURITY_ARCHITECTURE.md §6).
    if (isBcryptHash(user.passwordHash)) {
      const newHash = await hashPassword(password);
      await this.usersService.updatePasswordHash(user.id, newHash);
    }

    return user;
  }

  async login(user: any) {
    // Bloqueio/inatividade de conta (ex.: "Bloquear Acesso" no módulo de Recursos
    // Humanos) precisa impedir login de verdade — antes desta checagem, User.status
    // era gravado mas nunca lido no fluxo de autenticação, então bloquear alguém
    // não tinha efeito nenhum na prática.
    if (user.status === UserStatus.BLOQUEADO) throw new ForbiddenException('Sua conta está bloqueada. Fale com o administrador.');
    if (user.status === UserStatus.INATIVO) throw new ForbiddenException('Sua conta está inativa.');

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
    const userData = await this.usersService.findOne(user.id);
    return { ...tokens, user: userData };
  }

  // Validar código MFA e trocar tempToken pelos tokens definitivos
  async loginWithMfa(tempToken: string, mfaCode: string) {
    const payload = await this.verifyTempToken(tempToken, 'mfa-pending');

    const valid = await this.mfaService.validateCode(payload.sub, mfaCode);
    if (!valid) throw new UnauthorizedException('Código MFA inválido');

    const user = await this.usersService.findOne(payload.sub);
    const tokens = await this.getTokens(user.id, user.email, user.role, (user as any).tenantId);
    await this.usersService.updateRefreshToken(user.id, tokens.refresh_token);
    await this.usersService.updateLastLogin(user.id);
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
  async mfaSetupComplete(tempToken: string, code: string) {
    const payload = await this.verifyTempToken(tempToken, 'mfa-setup-required');
    await this.mfaService.verifyAndEnable(payload.sub, code);

    const user = await this.usersService.findOne(payload.sub);
    const tokens = await this.getTokens(user.id, user.email, user.role, (user as any).tenantId);
    await this.usersService.updateRefreshToken(user.id, tokens.refresh_token);
    await this.usersService.updateLastLogin(user.id);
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

  async logout(userId: string) {
    await this.usersService.updateRefreshToken(userId, null);
    return { success: true, message: 'Sessão encerrada com sucesso' };
  }

  async me(userId: string) {
    return this.usersService.findOne(userId);
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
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
    return { success: true, message: 'Senha alterada com sucesso' };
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

  async resetPassword(token: string, newPassword: string): Promise<{ success: boolean; message: string }> {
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
    return { success: true, message: 'Senha redefinida com sucesso.' };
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
