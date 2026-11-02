import { Injectable, BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as speakeasy from 'speakeasy';
import * as QRCode from 'qrcode';
import { verifyPassword } from '../common/utils/password.util';
import { User } from '../users/entities/user.entity';
import { Role } from '../roles/roles.enum';

// Perfis que operam a plataforma ou administram uma franquia exigem MFA.
// RBAC Closure Audit (item 2 §10): SUPPORT_ADMIN e AUDITOR_ADMIN entram na lista.
// SUPPORT_ADMIN opera exportação e anonimização de dados pessoais (LGPD) em
// escopo de rede; AUDITOR_ADMIN lê trilhas financeiras/SIEM de toda a plataforma.
// Administradores de franquia também são obrigados, independentemente da
// política opcional por tenant: TENANT_ADMIN é a conta criada no onboarding,
// MANAGER administra a operação e FRANCHISEE é o papel legado do portal.
export const MFA_REQUIRED_ROLES: Role[] = [
  Role.MASTER_ADMIN,
  Role.SUPER_ADMIN,
  Role.FINANCIAL_ADMIN,
  Role.SUPPORT_ADMIN,
  Role.AUDITOR_ADMIN,
  Role.TENANT_ADMIN,
  Role.MANAGER,
  Role.FRANCHISEE,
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
    // Com MFA já ativo, gerar um segredo novo SOBRESCREVIA o mfaSecret em uso:
    // quem tivesse só um access token (sem senha nem o 2º fator) trocava o TOTP
    // da vítima pelo dele. Reemitir o segredo agora exige desativar antes via
    // POST /auth/mfa/disable, que pede senha + código TOTP corrente.
    if (user.mfaEnabled) {
      throw new ConflictException('MFA já está ativo. Desative-o (senha + código atual) antes de gerar um novo segredo.');
    }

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

  // Fechamento pra produção (2026-09-22) — achado real: desabilitar MFA só
  // exigia a senha atual. Um atacante que comprometesse só a senha (phishing,
  // reuso de credencial vazada de outro serviço) conseguia desligar o 2º
  // fator sozinho — justamente o cenário que o MFA existe pra cobrir (senha
  // comprometida, mas sem o dispositivo TOTP físico). Agora exige senha E
  // código TOTP corrente, mesma reautenticação forte usada em verifySetup.
  async disable(userId: string, currentPassword: string, totpCode: string): Promise<void> {
    const user = await this.usersRepo
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .addSelect('u.mfaSecret')
      .where('u.id = :id', { id: userId })
      .getOne();

    if (!user) throw new BadRequestException('Usuário não encontrado');

    const validPassword = await verifyPassword(user.passwordHash, currentPassword);
    if (!validPassword) throw new UnauthorizedException('Senha incorreta');

    if (user.mfaEnabled) {
      if (!user.mfaSecret) throw new BadRequestException('MFA em estado inconsistente — contate o suporte');
      const validCode = speakeasy.totp.verify({
        secret: user.mfaSecret,
        encoding: 'base32',
        token: totpCode ?? '',
        window: 1,
      });
      if (!validCode) throw new UnauthorizedException('Código MFA inválido');
    }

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
