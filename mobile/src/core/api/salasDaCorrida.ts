// P0-19 / RN-073 — salas `ride:<id>` em que o app precisa estar. O servidor
// esquece as salas de um socket quando a conexão cai; o socket.io-client
// reconecta sozinho, mas sem voltar às salas o passageiro parava de receber
// `driver.location`/`ride.cancelled` em silêncio depois de um túnel ou de o
// app ir para segundo plano. Aqui fica o registro (com contagem: duas telas da
// mesma corrida podem se sobrepor numa troca de fase) e o reenvio no reconnect.

type Emitir = (evento: 'ride.join' | 'ride.leave', payload: { rideId: string }) => void;

export class SalasDaCorrida {
  private readonly contagem = new Map<string, number>();

  constructor(private readonly emitir: Emitir) {}

  entrar(rideId: string): void {
    const n = this.contagem.get(rideId) ?? 0;
    this.contagem.set(rideId, n + 1);
    if (n === 0) this.emitir('ride.join', { rideId });
  }

  sair(rideId: string): void {
    const n = this.contagem.get(rideId) ?? 0;
    if (n <= 1) {
      this.contagem.delete(rideId);
      if (n === 1) this.emitir('ride.leave', { rideId });
      return;
    }
    this.contagem.set(rideId, n - 1);
  }

  /** Chamado a cada (re)conexão: volta a todas as salas ainda em uso. */
  reentrarTodas(): void {
    for (const rideId of this.contagem.keys()) this.emitir('ride.join', { rideId });
  }

  ativas(): string[] {
    return [...this.contagem.keys()];
  }
}
