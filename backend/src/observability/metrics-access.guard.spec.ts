import { UnauthorizedException } from '@nestjs/common';
import { MetricsAccessGuard } from './metrics-access.guard';
import { Role } from '../roles/roles.enum';

// TD-M08: /metrics deixou de ser público — exige METRICS_TOKEN, IP na allowlist
// ou JWT de papel MASTER_ADMIN/SUPER_ADMIN/AUDITOR_ADMIN. Fail-closed em produção.
function ctx(headers: Record<string, string> = {}, ip = '10.0.0.5') {
  return {
    switchToHttp: () => ({ getRequest: () => ({ headers, ip, socket: { remoteAddress: ip } }) }),
  } as any;
}

describe('MetricsAccessGuard (TD-M08)', () => {
  const jwt = { verify: jest.fn() };
  const mk = (cfg: Record<string, any>) =>
    new MetricsAccessGuard(jwt as any, { get: (k: string) => cfg[k] } as any);

  beforeEach(() => jest.clearAllMocks());

  it('aceita o bearer estático METRICS_TOKEN correto', () => {
    const g = mk({ METRICS_TOKEN: 's3cr3t', NODE_ENV: 'production' });
    expect(g.canActivate(ctx({ authorization: 'Bearer s3cr3t' }))).toBe(true);
  });

  it('rejeita bearer estático errado', () => {
    const g = mk({ METRICS_TOKEN: 's3cr3t', NODE_ENV: 'production' });
    expect(() => g.canActivate(ctx({ authorization: 'Bearer errado' }))).toThrow(UnauthorizedException);
  });

  it('aceita IP na allowlist', () => {
    const g = mk({ METRICS_IP_ALLOWLIST: '1.2.3.4, 10.0.0.5', NODE_ENV: 'production' });
    expect(g.canActivate(ctx({}, '10.0.0.5'))).toBe(true);
  });

  it('aceita JWT de papel AUDITOR_ADMIN', () => {
    jwt.verify.mockReturnValue({ role: Role.AUDITOR_ADMIN });
    const g = mk({ JWT_SECRET: 'x', NODE_ENV: 'production' });
    expect(g.canActivate(ctx({ authorization: 'Bearer jwt-valido' }))).toBe(true);
  });

  it('rejeita JWT de papel comum', () => {
    jwt.verify.mockReturnValue({ role: Role.DRIVER });
    const g = mk({ JWT_SECRET: 'x', NODE_ENV: 'production' });
    expect(() => g.canActivate(ctx({ authorization: 'Bearer jwt-driver' }))).toThrow(UnauthorizedException);
  });

  it('produção sem nada configurado nem credencial → nega (fail-closed)', () => {
    const g = mk({ NODE_ENV: 'production' });
    expect(() => g.canActivate(ctx())).toThrow(UnauthorizedException);
  });

  it('fora de produção e sem nada configurado → libera (dev)', () => {
    const g = mk({ NODE_ENV: 'development' });
    expect(g.canActivate(ctx())).toBe(true);
  });
});
