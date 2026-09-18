import { ServiceUnavailableException } from '@nestjs/common';

// OPERAÇÃO ZERO PENDÊNCIAS (achado A-3, 2026-09-12) — causa raiz comprovada:
// argon2id é CPU-bound (custo default da lib: m=64MiB, t=3, p=4) e, sem
// limite, uma rajada de N logins concorrentes dispara N verificações
// argon2 ao mesmo tempo. Em host de 4 vCPU isso satura a CPU (medido:
// 667% de uso com 12 concorrentes) e a aquisição de conexão do pool `pg`
// — que também precisa de CPU pra ser processada pelo event loop — estoura
// o `connectionTimeoutMillis`, virando 500 pro cliente (e derrubando junto
// o AuditLogsSealer, que compete pelo mesmo pool).
//
// Fila com limite de concorrência: no máximo `maxConcurrent` operações de
// hash/verify rodam ao mesmo tempo; o resto espera na fila em vez de
// competir por CPU. Se a fila não esvaziar dentro de `maxQueueWaitMs`,
// falha rápido e PREVISÍVEL (503, nunca 500) em vez de deixar o cliente
// esperar um timeout de banco que nada tem a ver com a causa real.
export class ConcurrencyLimiter {
  private running = 0;
  private readonly queue: Array<{ resolve: () => void; reject: (e: Error) => void; enqueuedAt: number }> = [];

  constructor(
    private readonly maxConcurrent: number,
    private readonly maxQueueWaitMs: number,
    private readonly label: string,
  ) {}

  async run<T>(fn: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }

  private acquire(): Promise<void> {
    if (this.running < this.maxConcurrent) {
      this.running++;
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const entry = { resolve, reject, enqueuedAt: Date.now() };
      this.queue.push(entry);
      const timer = setTimeout(() => {
        const idx = this.queue.indexOf(entry);
        if (idx !== -1) {
          this.queue.splice(idx, 1);
          reject(new ServiceUnavailableException(
            `Serviço sob alta demanda (fila de ${this.label} cheia) — tente novamente em alguns segundos.`,
          ));
        }
      }, this.maxQueueWaitMs);
      // não deixa o timer segurar o processo vivo sozinho (ex.: testes)
      (timer as any).unref?.();
      entry.resolve = () => { clearTimeout(timer); resolve(); };
    });
  }

  private release(): void {
    const next = this.queue.shift();
    if (next) {
      next.resolve();
    } else {
      this.running--;
    }
  }

  /** Estado atual — exposto pra métricas/observabilidade. */
  stats() {
    return { running: this.running, queued: this.queue.length, maxConcurrent: this.maxConcurrent };
  }
}
