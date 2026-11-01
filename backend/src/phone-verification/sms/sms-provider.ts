import { Logger } from '@nestjs/common';

// RN-038 / D4 — envio de SMS atrás de interface. Hoje só existe o adapter de
// LOG (desenvolvimento); o adapter real depende do dono escolher o provedor
// e fornecer a credencial (bloqueio B-03). Trocar de provedor = novo adapter,
// nenhuma mudança no fluxo de OTP.
export interface SmsProvider {
  readonly nome: string;
  enviar(telefoneE164: string, mensagem: string, meta: { codigo: string }): Promise<void>;
}

export const SMS_PROVIDER = Symbol('SMS_PROVIDER');

export function mascararTelefone(e164: string): string {
  return e164.length > 6 ? `${e164.slice(0, 5)}*****${e164.slice(-2)}` : '***';
}

// Adapter de desenvolvimento: escreve o código no log do backend (só fora de
// produção). Em NODE_ENV=production o código NUNCA vai para o log — o
// adapter só existe ali se SMS_PROVIDER=log for definido explicitamente
// (ambiente local que roda a imagem de produção), e mesmo assim só registra
// o telefone mascarado.
export class LogSmsProvider implements SmsProvider {
  readonly nome = 'log';
  private readonly logger = new Logger('SmsProvider:log');

  constructor(private readonly producao: boolean) {}

  async enviar(telefoneE164: string, _mensagem: string, meta: { codigo: string }): Promise<void> {
    if (this.producao) {
      this.logger.warn(`OTP gerado para ${mascararTelefone(telefoneE164)} — SMS NÃO enviado (adapter de log; código oculto em produção)`);
      return;
    }
    this.logger.log(`[DEV] OTP para ${mascararTelefone(telefoneE164)}: ${meta.codigo}`);
  }
}

// Resolve o adapter pela configuração. Sem provedor em produção → null
// (o envio responde 503 SMS_PROVIDER_NOT_CONFIGURED; nunca finge enviar).
export function resolverSmsProvider(env: { SMS_PROVIDER?: string; NODE_ENV?: string }): SmsProvider | null {
  const producao = env.NODE_ENV === 'production';
  const nome = (env.SMS_PROVIDER ?? '').trim().toLowerCase();
  if (nome === 'log') return new LogSmsProvider(producao);
  if (!nome) return producao ? null : new LogSmsProvider(false);
  // Provedor real ainda não implementado (B-03) — configuração inválida.
  return null;
}
