import { HttpException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { accessDoCookie } from '../session-cookies';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserStatus } from '../../users/entities/user.entity';
import { Tenant, TenantStatus } from '../../tenants/entities/tenant.entity';
import { MFA_REQUIRED_ROLES } from '../mfa.service';

// RBAC Closure Audit (item 5 §10): estados de tenant que derrubam o acesso na
// requisição seguinte (não só no login/refresh). Mesmo conjunto que
// auth.service.login já rejeita.
const TENANT_STATUS_BLOQUEADORES = new Set<TenantStatus>([
  TenantStatus.SUSPENSO,
  TenantStatus.BLOQUEADO,
  TenantStatus.ENCERRADO,
]);

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    configService: ConfigService,
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
    @InjectRepository(Tenant) private readonly tenantsRepo: Repository<Tenant>,
  ) {
    super({
      // Bearer (app mobile, integrações) OU cookie HttpOnly do painel (com o
      // header X-Auth-Mode — ver auth/session-cookies.ts).
      jwtFromRequest: ExtractJwt.fromExtractors([ExtractJwt.fromAuthHeaderAsBearerToken(), accessDoCookie]),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET'),
    });
  }

  async validate(payload: any) {
    if (!payload?.sub) throw new UnauthorizedException('Token inválido');

    return this.revalidar(payload).catch((e) => {
      // Erro de auth genuíno (conta inválida/inativa etc.) → propaga como 401.
      if (e instanceof HttpException) throw e;
      // Erro de INFRA (banco fora, timeout de query, pool esgotado): NÃO é
      // "sessão expirada" — devolver 401 aqui faz o cliente deslogar o usuário
      // em massa durante um blip de banco. É indisponibilidade → 503.
      throw new ServiceUnavailableException('Serviço de autenticação indisponível no momento.');
    });
  }

  private async revalidar(payload: any) {
    // RBAC-04 (RBAC Platform Review): revalidação da CONTA por request.
    const user = await this.usersRepo.findOne({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true, tenantId: true, status: true, tokenVersion: true, mfaEnabled: true },
    });
    if (!user) throw new UnauthorizedException('Sessão inválida — conta não encontrada');
    if (user.status !== UserStatus.ATIVO) {
      throw new UnauthorizedException('Sua conta não está ativa. Faça login novamente.');
    }
    if (payload.role && user.role !== payload.role) {
      throw new UnauthorizedException('Suas permissões mudaram. Faça login novamente.');
    }
    if (MFA_REQUIRED_ROLES.includes(user.role) && !user.mfaEnabled) {
      throw new UnauthorizedException('MFA obrigatório. Faça login para concluir a configuração.');
    }
    // GATE HR — Configurações real enforcement ("Permitir Múltiplos Logins").
    // `payload.tokenVersion === undefined` cobre tokens emitidos ANTES deste
    // deploy (sem a claim) — nunca desloga em massa na hora do release; eles
    // somem sozinhos no próprio expiresIn (máx. o tempo de sessão configurado).
    if (payload.tokenVersion !== undefined && payload.tokenVersion !== user.tokenVersion) {
      throw new UnauthorizedException('Sessão encerrada — um novo login foi feito em outro dispositivo.');
    }

    // RBAC Closure Audit (item 5 §10): revalidação do TENANT por request. Antes,
    // suspender/bloquear/encerrar uma franquia só valia no próximo login —
    // o token de 15 min continuava operando. Papéis globais da Matriz
    // (sem tenantId) não são afetados.
    if (user.tenantId) {
      const tenant = await this.tenantsRepo.findOne({
        where: { id: user.tenantId },
        select: { id: true, status: true },
      });
      if (!tenant || TENANT_STATUS_BLOQUEADORES.has(tenant.status)) {
        throw new UnauthorizedException('A operação (franquia) desta conta está suspensa ou bloqueada.');
      }
    }

    return {
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId ?? payload.tenantId ?? null,
    };
  }
}
