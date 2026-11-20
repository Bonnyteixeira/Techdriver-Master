import { ModuleAccessGuard } from './module-access.guard';
import { CanActivate, ExecutionContext, INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { PerUserThrottlerGuard } from './per-user-throttler.guard';
import { AuthController } from '../../auth/auth.controller';
import { AuthService } from '../../auth/auth.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { LocalAuthGuard } from '../../auth/guards/local.guard';
import { JwtRefreshGuard } from '../../auth/guards/jwt-refresh.guard';
import { MfaController } from '../../auth/mfa.controller';
import { MfaService } from '../../auth/mfa.service';
import { WalletsController } from '../../wallets/wallets.controller';
import { WalletsService } from '../../wallets/wallets.service';

// Prova de que o rate-limit por rota DISPARA de verdade — não só que o
// decorator foi escrito. Sobe uma aplicação Nest real (HTTP de verdade, porta
// efêmera) com o MESMO ThrottlerModule.forRoot do app.module e o MESMO guard
// global (PerUserThrottlerGuard, balde por `sub` do JWT), usando os
// controllers reais; só os services são mocks e o JwtAuthGuard é trocado por
// um que popula req.user a partir do token (a assinatura não importa aqui —
// o throttler roda antes e só usa o `sub` como chave do balde).
//
// Limites esperados (por usuário, janela de 60 s):
//  - 10 req: mfa/setup e ajustes de carteira — mesmo padrão de
//    POST /withdrawal-requests(/minha) e /passengers/me/wallet/topup-pix;
//  - 5 req: as duas rotas que conferem a senha atual (change-password e
//    verify-password), alinhadas no teto mais restritivo.

const LIMITE = 10;
const LIMITE_SENHA = 5;

function bearer(sub: string): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `Bearer ${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub })}.assinatura-irrelevante`;
}

// Popula req.user como o JwtStrategy faria (sub vindo do payload do token).
const jwtFake: CanActivate = {
  canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const token = String(req.headers.authorization ?? '').split('.')[1] ?? '';
    const payload = JSON.parse(Buffer.from(token, 'base64url').toString('utf8') || '{}');
    req.user = { sub: payload.sub, role: 'MASTER_ADMIN', tenantId: null };
    return true;
  },
};

async function subirApp(controllers: any[], providers: any[]): Promise<{ app: INestApplication; url: string }> {
  const moduleRef = await Test.createTestingModule({
    // Mesma configuração global do app.module.ts.
    imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 300, blockDuration: 5000 }])],
    controllers,
    providers: [...providers, { provide: APP_GUARD, useClass: PerUserThrottlerGuard }],
  })
    .overrideGuard(JwtAuthGuard).useValue(jwtFake)
    .overrideGuard(LocalAuthGuard).useValue(jwtFake)
    .overrideGuard(JwtRefreshGuard).useValue(jwtFake)
    .overrideGuard(ModuleAccessGuard).useValue({ canActivate: () => true })
    .compile();
  const app = moduleRef.createNestApplication({ logger: false });
  await app.listen(0);
  return { app, url: await app.getUrl() };
}

async function rajada(url: string, method: string, path: string, sub: string, n: number, body: object = {}): Promise<number[]> {
  const status: number[] = [];
  for (let i = 0; i < n; i++) {
    const r = await fetch(`${url}${path}`, {
      method,
      headers: { authorization: bearer(sub), 'content-type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body),
    });
    status.push(r.status);
  }
  return status;
}

describe('Rate-limit das rotas sensíveis (HTTP real, ThrottlerModule + PerUserThrottlerGuard)', () => {
  describe('PATCH /auth/change-password', () => {
    let app: INestApplication;
    let url: string;
    const authService = {
      changePassword: jest.fn().mockResolvedValue({ success: true }),
      verifyCurrentPassword: jest.fn().mockResolvedValue(true),
      me: jest.fn().mockResolvedValue({}),
    };

    beforeAll(async () => {
      ({ app, url } = await subirApp([AuthController], [{ provide: AuthService, useValue: authService }]));
    });
    afterAll(async () => { await app.close(); });

    it(`aceita ${LIMITE_SENHA} trocas de senha por minuto e devolve 429 na ${LIMITE_SENHA + 1}ª`, async () => {
      const status = await rajada(url, 'PATCH', '/auth/change-password', 'user-cp-a', LIMITE_SENHA + 1, { currentPassword: 'x', newPassword: 'y', confirmPassword: 'y' });
      expect(status.slice(0, LIMITE_SENHA)).toEqual(Array(LIMITE_SENHA).fill(200));
      expect(status[LIMITE_SENHA]).toBe(429);
      expect(authService.changePassword).toHaveBeenCalledTimes(LIMITE_SENHA); // a 6ª nem chega ao service
    });

    it(`verify-password tem o MESMO teto: ${LIMITE_SENHA} por minuto e 429 na ${LIMITE_SENHA + 1}ª`, async () => {
      const status = await rajada(url, 'POST', '/auth/verify-password', 'user-vp-a', LIMITE_SENHA + 1, { password: 'x' });
      expect(status.slice(0, LIMITE_SENHA)).toEqual(Array(LIMITE_SENHA).fill(200));
      expect(status[LIMITE_SENHA]).toBe(429);
    });

    it('o balde é por usuário: outro usuário continua livre depois que o primeiro estourou', async () => {
      const status = await rajada(url, 'PATCH', '/auth/change-password', 'user-cp-b', 1, { currentPassword: 'x', newPassword: 'y', confirmPassword: 'y' });
      expect(status).toEqual([200]);
    });

    it('controle: rota sem @Throttle próprio (GET /auth/me) segue só o global de 300/min', async () => {
      const status = await rajada(url, 'GET', '/auth/me', 'user-cp-a', LIMITE + 5);
      expect(status.every((s) => s === 200)).toBe(true);
    });
  });

  describe('POST /auth/mfa/setup', () => {
    let app: INestApplication;
    let url: string;
    const mfaService = { generateSecret: jest.fn().mockResolvedValue({ otpauthUrl: 'otpauth://x', qrCode: 'data:', secret: 'S' }) };

    beforeAll(async () => {
      ({ app, url } = await subirApp([MfaController], [{ provide: MfaService, useValue: mfaService }]));
    });
    afterAll(async () => { await app.close(); });

    it(`aceita ${LIMITE} gerações de secret TOTP por minuto e devolve 429 na ${LIMITE + 1}ª`, async () => {
      const status = await rajada(url, 'POST', '/auth/mfa/setup', 'user-mfa-a', LIMITE + 1);
      expect(status.slice(0, LIMITE)).toEqual(Array(LIMITE).fill(201));
      expect(status[LIMITE]).toBe(429);
      expect(mfaService.generateSecret).toHaveBeenCalledTimes(LIMITE); // a 11ª não grava secret novo
    });

    it('o balde é por usuário: outro usuário continua livre depois que o primeiro estourou', async () => {
      const status = await rajada(url, 'POST', '/auth/mfa/setup', 'user-mfa-b', 1);
      expect(status).toEqual([201]);
    });
  });

  // Ajustes administrativos de carteira (Gestão Operacional > Carteiras). O
  // RolesGuard é o REAL (req.user = MASTER_ADMIN via jwtFake).
  describe.each([
    ['ajustar-saldo', 'ajustarSaldo', { walletId: 'w-1', amount: 10, motivo: 'teste', mfaCode: '123456' }],
    ['bloquear-saldo', 'bloquearSaldo', { walletId: 'w-1', amount: 10, motivo: 'teste' }],
    ['liberar-saldo', 'liberarSaldo', { walletId: 'w-1', amount: 10, motivo: 'teste' }],
  ] as const)('POST /wallets/%s', (rota, metodo, body) => {
    let app: INestApplication;
    let url: string;
    const walletsService = {
      ajustarSaldo: jest.fn().mockResolvedValue({}),
      bloquearSaldo: jest.fn().mockResolvedValue({}),
      liberarSaldo: jest.fn().mockResolvedValue({}),
      resumoMatriz: jest.fn().mockResolvedValue({}),
    };

    beforeAll(async () => {
      ({ app, url } = await subirApp([WalletsController], [{ provide: WalletsService, useValue: walletsService }]));
    });
    afterAll(async () => { await app.close(); });

    it(`aceita ${LIMITE} por minuto e devolve 429 na ${LIMITE + 1}ª`, async () => {
      const status = await rajada(url, 'POST', `/wallets/${rota}`, `user-${rota}-a`, LIMITE + 1, body);
      expect(status.slice(0, LIMITE)).toEqual(Array(LIMITE).fill(201));
      expect(status[LIMITE]).toBe(429);
      expect(walletsService[metodo]).toHaveBeenCalledTimes(LIMITE); // a 11ª não mexe em saldo
    });

    it('o balde é por usuário: outro usuário continua livre depois que o primeiro estourou', async () => {
      const status = await rajada(url, 'POST', `/wallets/${rota}`, `user-${rota}-b`, 1, body);
      expect(status).toEqual([201]);
    });

    it('controle: leitura sem @Throttle próprio (GET /wallets/matriz/resumo) segue só o global', async () => {
      const status = await rajada(url, 'GET', '/wallets/matriz/resumo', `user-${rota}-a`, LIMITE + 5);
      expect(status.every((s) => s === 200)).toBe(true);
    });
  });
});
