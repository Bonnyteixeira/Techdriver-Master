import { Injectable, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as speakeasy from 'speakeasy';
import * as QRCode from 'qrcode';
import { verifyPassword } from '../common/utils/password.util';
import { User } from '../users/entities/user.entity';
import { Role } from '../roles/roles.enum';

// doc/10 §MFA — roles que exigem MFA obrigatório
export const MFA_REQUIRED_ROLES: Role[] = [
  Role.MASTER_ADMIN,
  Role.SUPER_ADMIN,
  Role.FINANCIAL_ADMIN,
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
      window: 2,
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
      window: 2,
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
