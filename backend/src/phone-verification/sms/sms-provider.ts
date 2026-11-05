import { Logger } from '@nestjs/common';

// RN-038 / D4 — canal de entrega do OTP atrás de interface. D4 revisada em
// 2026-11-01: o canal PADRÃO é WhatsApp (adapter em
// canal/whatsapp-otp-provider.ts, usando a integração já cadastrada no
// painel); SMS fica como alternativa opcional (OTP_CHANNEL=sms), hoje só com
// o adapter de LOG. Trocar de provedor = novo adapter, nenhuma mudança no
// fluxo de OTP.
export type CanalOtp = 'WHATSAPP' | 'SMS';

export interface OtpCanalProvider {
  readonly nome: string;
  readonly canal: CanalOtp;
  enviar(telefoneE164: string, mensagem: string, meta: { codigo: string; validadeMin: number }): Promise<void>;
}

/** Nome histórico (Etapa 1) — o adapter de SMS é um canal de OTP como outro qualquer. */
export type SmsProvider = OtpCanalProvider;

// Falha do provedor ao entregar (HTTP != 2xx, rede). O service responde 503
// OTP_SEND_FAILED e descarta o código gerado (nunca deixa um código "válido"
// que o usuário não recebeu contando na janela de envios).
export class OtpEnvioFalhouError extends Error {
  constructor(readonly canal: CanalOtp, motivo: string) {
    super(motivo);
    this.name = 'OtpEnvioFalhouError';
  }
}

export function mascararTelefone(e164: string): string {
  return e164.length > 6 ? `${e164.slice(0, 5)}*****${e164.slice(-2)}` : '***';
}

// Adapter de desenvolvimento: escreve o código no log do backend (só fora de
// produção). Em NODE_ENV=production o código NUNCA vai para o log — o
// adapter só existe ali se SMS_PROVIDER=log for definido explicitamente
// (ambiente local que roda a imagem de produção), e mesmo assim só registra
// o telefone mascarado. `canal` = o canal que ele está simulando (o app
// mostra "WhatsApp" ou "SMS" conforme a resposta do envio).
export class LogSmsProvider implements OtpCanalProvider {
  readonly nome = 'log';
  private readonly logger = new Logger('SmsProvider:log');

  constructor(private readonly producao: boolean, readonly canal: CanalOtp = 'SMS') {}

  async enviar(telefoneE164: string, _mensagem: string, meta: { codigo: string }): Promise<void> {
    if (this.producao) {
      this.logger.warn(`OTP gerado para ${mascararTelefone(telefoneE164)} — NÃO enviado (adapter de log; código oculto em produção)`);
      return;
    }
    this.logger.log(`[DEV] OTP (${this.canal}) para ${mascararTelefone(telefoneE164)}: ${meta.codigo}`);
  }
}

// Resolve o adapter de SMS pela configuração. Sem provedor em produção → null
// (o envio responde 503 SMS_PROVIDER_NOT_CONFIGURED; nunca finge enviar).
export function resolverSmsProvider(env: { SMS_PROVIDER?: string; NODE_ENV?: string }): OtpCanalProvider | null {
  const producao = env.NODE_ENV === 'production';
  const nome = (env.SMS_PROVIDER ?? '').trim().toLowerCase();
  if (nome === 'log') return new LogSmsProvider(producao);
  if (!nome) return producao ? null : new LogSmsProvider(false);
  // Provedor de SMS real não implementado (D4 revisada: SMS é opcional) —
  // configuração inválida.
  return null;
}
