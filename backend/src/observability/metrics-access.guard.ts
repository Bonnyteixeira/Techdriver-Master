import { CanActivate, ExecutionContext, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';
import { Role } from '../roles/roles.enum';

// TD-M08 (Remediação Go-Live): antes, GET /metrics era @Public() e o nginx o
// proxeava — qualquer um lia heap/GC, nomes internos de rotas + volumetria e
// os contadores de pagamentos (volume e taxa de falha). Agora o acesso exige,
// em ordem de tentativa:
//   1. um bearer estático `METRICS_TOKEN` (para o coletor Prometheus, que não
//      carrega JWT) — comparado em tempo constante;
//   2. OU um IP na allowlist `METRICS_IP_ALLOWLIST` (CSV; usa o IP real do
//      cliente — requer `trust proxy`, ver main.ts / TD-M09);
//   3. OU um JWT válido de papel MASTER_ADMIN / SUPER_ADMIN / AUDITOR_ADMIN.
// Em produção, se nenhum dos três mecanismos estiver configurado nem presente,
// nega (fail-closed). Fora de produção, libera para não travar o dev local.
const PAPEIS_METRICAS: readonly string[] = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.AUDITOR_ADMIN];

@Injectable()
export class MetricsAccessGuard implements CanActivate {
  private readonly logger = new Logger(MetricsAccessGuard.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const isProd = this.config.get('NODE_ENV') === 'production';

    const token = this.config.get<string>('METRICS_TOKEN');
    const allowlist = (this.config.get<string>('METRICS_IP_ALLOWLIST') ?? '')
      .split(',').map((s) => s.trim()).filter(Boolean);

    const authHeader: string | undefined = req.headers?.authorization;
    const bearer = authHeader?.replace(/^Bearer\s+/i, '');

    // 1. Bearer estático (coletor)
    if (token && bearer) {
      const a = Buffer.from(bearer, 'utf8');
      const b = Buffer.from(token, 'utf8');
      if (a.length === b.length && timingSafeEqual(a, b)) return true;
    }

    // 2. IP allowlist (usa o IP real quando `trust proxy` está configurado)
    const ip: string = req.ip ?? req.socket?.remoteAddress ?? '';
    if (allowlist.length && (allowlist.includes(ip) || allowlist.includes(ip.replace(/^::ffff:/, '')))) {
      return true;
    }

    // 3. JWT de papel autorizado
    if (bearer) {
      try {
        const payload = this.jwtService.verify(bearer, { secret: this.config.get('JWT_SECRET') });
        if (payload?.role && PAPEIS_METRICAS.includes(payload.role)) return true;
      } catch {
        /* cai no fail-closed abaixo */
      }
    }

    // Fail-closed em produção; liberado fora de produção quando nada foi configurado.
    if (!isProd && !token && !allowlist.length) return true;

    throw new UnauthorizedException('Acesso a /metrics requer METRICS_TOKEN, IP na allowlist, ou JWT de papel MASTER_ADMIN/SUPER_ADMIN/AUDITOR_ADMIN.');
  }
}
