import { Injectable, Logger, OnModuleDestroy, HttpException, HttpStatus } from '@nestjs/common';
import { createHash } from 'crypto';
import Redis from 'ioredis';

// TD-M06 (Remediação Go-Live): bloqueio PROGRESSIVO de conta por tentativas de
// login falhas. Antes, a única defesa era o @nestjs/throttler por IP — um
// ataque distribuído (ou atrás de CGNAT) passava direto. Agora: contador por
// e-mail (normalizado + hasheado na chave, para não gravar o e-mail em claro
// no Redis), com janelas crescentes:
//   • 5 falhas   → 15 min
//   • 10 falhas  → 1 h
//   • 15+ falhas → 24 h
// Reaproveita a infra de Redis já existente (REDIS_HOST/PORT/PASSWORD, mesma de
// BullMQ / socket.io-adapter / dashboard-cache). Fallback em memória se o Redis
// estiver fora — nunca derruba o login, só perde a coordenação entre réplicas.
// LOGIN_THROTTLE_DISABLE=1 desliga (útil para a suíte de testes).

interface TentativaEstado {
  count: number;
  lockedUntil: number; // epoch ms; 0 = não bloqueado
}

const DEGRAUS: { falhas: number; lockMs: number }[] = [
  { falhas: 15, lockMs: 24 * 60 * 60 * 1000 },
  { falhas: 10, lockMs: 60 * 60 * 1000 },
  { falhas: 5, lockMs: 15 * 60 * 1000 },
];
const TTL_SEGUNDOS = 24 * 60 * 60;

@Injectable()
export class LoginThrottleService implements OnModuleDestroy {
  private readonly logger = new Logger('LoginThrottle');
  private redis: Redis | null = null;
  private readonly local = new Map<string, TentativaEstado>();
  private readonly desligado = process.env.LOGIN_THROTTLE_DISABLE === '1';

  constructor() {
    // Em teste, usa só o fallback em memória — não abre conexão Redis.
    if (this.desligado || process.env.NODE_ENV === 'test') return;
    try {
      this.redis = new Redis({
        host: process.env.REDIS_HOST || 'localhost',
        port: Number(process.env.REDIS_PORT) || 6379,
        password: process.env.REDIS_PASSWORD || undefined,
        connectTimeout: 3000,
        // GATE 6 (F-09): sem commandTimeout, um Redis CONGELADO (não caído —
        // partição de rede, GC-pause, docker pause) deixa `await redis.get()`
        // pendurado indefinidamente e o fallback em memória (que só dispara no
        // evento `error`) nunca é acionado — provado ao vivo no Gate 5:
        // `docker pause redis` travava POST /auth/login por 10s+. Com o
        // commandTimeout + o Promise.race de `comTimeout()`, qualquer comando
        // que não responder em 800ms cai imediatamente no fallback local.
        commandTimeout: 800,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        lazyConnect: false,
        retryStrategy: (times) => Math.min(times * 500, 5000),
      });
      this.redis.on('error', (err: Error) => {
        this.logger.warn(`Redis indisponível — lockout de login em fallback local. Causa: ${err.message}`);
      });
    } catch (err) {
      this.logger.warn(`Não foi possível iniciar o Redis do lockout de login: ${(err as Error).message}. Fallback local.`);
      this.redis = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    try { await this.redis?.quit(); } catch { /* já caiu */ }
  }

  private chave(email: string): string {
    const norm = (email ?? '').trim().toLowerCase();
    return `loginlock:${createHash('sha256').update(norm).digest('hex').slice(0, 32)}`;
  }

  // GATE 6 (F-09) — teto absoluto por operação de Redis. Nem o commandTimeout
  // do ioredis nem o try/catch cobrem 100% dos estados de "conexão viva mas
  // sem resposta"; este Promise.race garante que NENHUMA chamada de Redis do
  // caminho de login bloqueie a request por mais de `ms`.
  private comTimeout<T>(p: Promise<T>, ms = 900): Promise<T> {
    return Promise.race([
      p,
      new Promise<T>((_, reject) => setTimeout(() => reject(new Error('redis command timeout')), ms)),
    ]);
  }

  private async ler(key: string): Promise<TentativaEstado> {
    if (this.redis) {
      try {
        const raw = await this.comTimeout(this.redis.get(key));
        if (raw) return JSON.parse(raw) as TentativaEstado;
      } catch { /* cai no local */ }
    }
    return this.local.get(key) ?? { count: 0, lockedUntil: 0 };
  }

  private async gravar(key: string, estado: TentativaEstado): Promise<void> {
    if (this.redis) {
      try {
        await this.comTimeout(this.redis.set(key, JSON.stringify(estado), 'EX', TTL_SEGUNDOS));
        this.local.set(key, estado); // espelha no local: se o Redis cair no meio de uma janela, o lockout não some
        return;
      } catch { /* cai no local */ }
    }
    this.local.set(key, estado);
  }

  private async limpar(key: string): Promise<void> {
    if (this.redis) {
      try { await this.comTimeout(this.redis.del(key)); this.local.delete(key); return; } catch { /* cai no local */ }
    }
    this.local.delete(key);
  }

  /**
   * GATE HR — Configurações real enforcement. "Bloqueio Automático" +
   * "Tentativas de Login" (Recursos Humanos > Configurações > Usuários) dão
   * ao tenant um ajuste FINO sobre este mecanismo já existente, sem duplicá-lo:
   *   - policy.enabled === false → desliga o lockout pra este e-mail (a
   *     política do tenant abriu mão do bloqueio automático).
   *   - policy.maxAttempts → substitui os 3 degraus padrão (5/10/15) por um
   *     único degrau de 15min no limite configurado pelo tenant.
   * Sem policy (chamada antiga, ou usuário sem tenant/HR) = comportamento
   * global de sempre, sem nenhuma mudança.
   */
  private degraus(policy?: { enabled: boolean; maxAttempts?: number }): { falhas: number; lockMs: number }[] {
    if (policy?.maxAttempts) return [{ falhas: policy.maxAttempts, lockMs: 15 * 60 * 1000 }];
    return DEGRAUS;
  }

  /** Lança 423 (Locked) se a conta estiver em janela de bloqueio. */
  async assertNaoBloqueado(email: string, policy?: { enabled: boolean; maxAttempts?: number }): Promise<void> {
    if (this.desligado || policy?.enabled === false) return;
    const key = this.chave(email);
    const estado = await this.ler(key);
    if (estado.lockedUntil > Date.now()) {
      const restanteMin = Math.ceil((estado.lockedUntil - Date.now()) / 60000);
      throw new HttpException(
        `Muitas tentativas de login. Conta temporariamente bloqueada — tente novamente em ~${restanteMin} min.`,
        HttpStatus.LOCKED,
      );
    }
  }

  /**
   * Registra uma falha. Retorna a duração do bloqueio (ms) se esta falha
   * disparou/renovou um degrau de lockout, ou 0 caso contrário — o chamador
   * usa isso para emitir o evento SIEM.
   */
  async registrarFalha(email: string, policy?: { enabled: boolean; maxAttempts?: number }): Promise<number> {
    if (this.desligado || policy?.enabled === false) return 0;
    const key = this.chave(email);
    const estado = await this.ler(key);
    estado.count += 1;
    const degraus = this.degraus(policy);
    const degrau = degraus.find((d) => estado.count >= d.falhas && estado.count % d.falhas === 0)
      ?? degraus.find((d) => estado.count === d.falhas);
    let lockAplicado = 0;
    if (degrau) {
      estado.lockedUntil = Date.now() + degrau.lockMs;
      lockAplicado = degrau.lockMs;
    }
    await this.gravar(key, estado);
    return lockAplicado;
  }

  /** Login bem-sucedido — zera o contador. */
  async registrarSucesso(email: string): Promise<void> {
    if (this.desligado) return;
    await this.limpar(this.chave(email));
  }
}
