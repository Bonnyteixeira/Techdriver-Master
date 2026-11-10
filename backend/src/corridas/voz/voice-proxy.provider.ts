import { Injectable, Logger } from '@nestjs/common';

// ─────────────────────────────────────────────────────────────────────────────
//  RN-061 / D5 — ligação mascarada entre passageiro e motorista.
//
//  O app nunca recebe o telefone real da outra parte: quem quer ligar pede uma
//  sessão (POST /corridas/:id/ligar) e o provedor devolve um número
//  intermediário que encaminha a chamada só enquanto a corrida está ao vivo.
//
//  Provedor real ⏸ B-04 (o dono ainda vai escolher o serviço — Twilio Proxy,
//  Zenvia, Total Voice…). Até lá vale o NoopVoiceProxyProvider: a ligação fica
//  indisponível e o contato é pelo chat da corrida (F5-05). Um adapter novo só
//  precisa implementar esta interface e ser registrado em VOICE_PROXY_PROVIDER.
// ─────────────────────────────────────────────────────────────────────────────

export const VOICE_PROXY_PROVIDER = Symbol('VOICE_PROXY_PROVIDER');

export interface SessaoLigacao {
  /** Número que o app disca (nunca o da outra parte). */
  numeroMascarado: string;
  /** Até quando o número encaminha para esta corrida (ISO). */
  expiraEm: string;
}

export interface VoiceProxyProvider {
  /** O provedor atende este tenant? (false = o app esconde/desabilita a ligação). */
  disponivel(tenantId: string): boolean;
  abrirSessao(p: {
    tenantId: string;
    corridaId: string;
    telefoneOrigem: string;
    telefoneDestino: string;
  }): Promise<SessaoLigacao>;
}

@Injectable()
export class NoopVoiceProxyProvider implements VoiceProxyProvider {
  private readonly logger = new Logger(NoopVoiceProxyProvider.name);

  disponivel(): boolean {
    return false;
  }

  async abrirSessao(p: { corridaId: string }): Promise<SessaoLigacao> {
    this.logger.warn(`Ligação mascarada pedida na corrida ${p.corridaId} sem provedor configurado (B-04).`);
    throw new Error('Nenhum provedor de ligação mascarada configurado');
  }
}
