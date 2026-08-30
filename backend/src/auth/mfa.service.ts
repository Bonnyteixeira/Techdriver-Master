import { Injectable, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as speakeasy from 'speakeasy';
import * as QRCode from 'qrcode';
import { verifyPassword } from '../common/utils/password.util';
import { User } from '../users/entities/user.entity';
import { Role } from '../roles/roles.enum';

// doc/10 §MFA — roles que exigem MFA obrigatório.
// RBAC Closure Audit (item 2 §10): SUPPORT_ADMIN e AUDITOR_ADMIN entram na lista.
// SUPPORT_ADMIN opera exportação e anonimização de dados pessoais (LGPD) em
// escopo de rede; AUDITOR_ADMIN lê trilhas financeiras/SIEM de toda a plataforma.
// Ambos os papéis exigem 2º fator, igual aos demais papéis de escopo global.
export const MFA_REQUIRED_ROLES: Role[] = [
  Role.MASTER_ADMIN,
  Role.SUPER_ADMIN,
  Role.FINANCIAL_ADMIN,
  Role.SUPPORT_ADMIN,
  Role.AUDITOR_ADMIN,
];

@Injectable()
export class MfaService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
  ) {}

  async generateSecret(userId: string): Promise<{ otpauthUrl: string; qrCode: string; secret: string }> {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new BadRequestException('Usuário não encontrado');

    const secret = speakeasy.generateSecret({
      name: `TechDriver (${user.email})`,
      issuer: 'TechDriver',
      length: 20,
    });

    // Salva o secret pendente (ainda não ativado)
    await this.usersRepo.update(userId, { mfaSecret: secret.base32 });

    const qrCode = await QRCode.toDataURL(secret.otpauth_url);
    return { otpauthUrl: secret.otpauth_url, qrCode, secret: secret.base32 };
  }

  async verifyAndEnable(userId: string, code: string): Promise<void> {
    const user = await this.usersRepo
      .createQueryBuilder('u')
      .addSelect('u.mfaSecret')
      .where('u.id = :id', { id: userId })
      .getOne();

    if (!user?.mfaSecret) throw new BadRequestException('Inicie o processo de configuração do MFA primeiro');

    const valid = speakeasy.totp.verify({
      secret: user.mfaSecret,
      encoding: 'base32',
      token: code,
      // TD-M06: janela reduzida de 2 para 1 — aceita o código atual ± 30s
      // (não ~5 códigos válidos simultâneos). Reduz o espaço de brute-force TOTP.
      window: 1,
    });
    if (!valid) throw new BadRequestException('Código MFA inválido');

    await this.usersRepo.update(userId, { mfaEnabled: true });
  }

  async validateCode(userId: string, code: string): Promise<boolean> {
    const user = await this.usersRepo
      .createQueryBuilder('u')
      .addSelect('u.mfaSecret')
      .where('u.id = :id', { id: userId })
      .getOne();

    if (!user?.mfaSecret) return false;

    return speakeasy.totp.verify({
      secret: user.mfaSecret,
      encoding: 'base32',
      token: code,
      // TD-M06: janela reduzida de 2 para 1 — aceita o código atual ± 30s
      // (não ~5 códigos válidos simultâneos). Reduz o espaço de brute-force TOTP.
      window: 1,
    });
  }

  async disable(userId: string, currentPassword: string): Promise<void> {
    const user = await this.usersRepo
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.id = :id', { id: userId })
      .getOne();

    if (!user) throw new BadRequestException('Usuário não encontrado');

    const validPassword = await verifyPassword(user.passwordHash, currentPassword);
    if (!validPassword) throw new UnauthorizedException('Senha incorreta');

    // RN-SEC-005: admins globais não podem desativar MFA
    if (MFA_REQUIRED_ROLES.includes(user.role)) {
      throw new BadRequestException('MFA é obrigatório para este perfil e não pode ser desativado');
    }

    await this.usersRepo.update(userId, { mfaEnabled: false, mfaSecret: null });
  }

  isMfaRequired(role: Role): boolean {
    return MFA_REQUIRED_ROLES.includes(role);
  }
}
