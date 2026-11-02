import { Logger } from '@nestjs/common';
import { SettingsService } from '../../settings/settings.service';
import { IntegrationsService } from '../../integrations/integrations.service';
import { executarComoRede } from '../../common/rls/rls-context';
import { CanalOtp, LogSmsProvider, OtpCanalProvider, resolverSmsProvider } from '../sms/sms-provider';
import { WhatsAppOtpProvider, lerConfigWhatsApp } from './whatsapp-otp-provider';

export type ModoOtp = 'whatsapp' | 'sms';

export interface EnvOtp {
  OTP_CHANNEL?: string;
  SMS_PROVIDER?: string;
  NODE_ENV?: string;
}

// D4 revisada (2026-11-01): WhatsApp é o canal PADRÃO — OTP_CHANNEL vazio ou
// "whatsapp". SMS só por opção explícita (OTP_CHANNEL=sms). Valor desconhecido
// cai no padrão (com aviso no boot), nunca desliga o OTP.
export function modoOtp(env: EnvOtp): ModoOtp {
  return (env.OTP_CHANNEL ?? '').trim().toLowerCase() === 'sms' ? 'sms' : 'whatsapp';
}

// RN-038 — decide, por envio, qual adapter entrega o código:
//   whatsapp → integração WhatsApp da franquia (escopo completo) → da Matriz
//              (settings tenant_id NULL) → fora de produção, adapter de log
//              (simulando WhatsApp) → null (503 OTP_CHANNEL_NOT_CONFIGURED);
//   sms      → resolverSmsProvider (log em dev; null em produção → 503
//              SMS_PROVIDER_NOT_CONFIGURED, comportamento da Etapa 1).
// Lê a config a cada envio (sem cache): trocar a integração no painel vale no
// próximo código, sem restart.
export class OtpCanalService {
  readonly modo: ModoOtp;
  private readonly producao: boolean;
  private readonly sms: OtpCanalProvider | null;
  private readonly logger = new Logger('OtpCanal');

  constructor(
    private readonly settings: Pick<SettingsService, 'findOwn'>,
    private readonly integrations: IntegrationsService,
    env: EnvOtp,
  ) {
    this.modo = modoOtp(env);
    this.producao = env.NODE_ENV === 'production';
    this.sms = this.modo === 'sms' ? resolverSmsProvider(env) : null;
    const bruto = (env.OTP_CHANNEL ?? '').trim().toLowerCase();
    if (bruto && bruto !== 'sms' && bruto !== 'whatsapp') {
      this.logger.warn(`OTP_CHANNEL="${bruto}" desconhecido — usando o padrão (whatsapp)`);
    }
  }

  /** Canal que o envio usa (ou usaria) — vai na resposta e no erro 503. */
  get canal(): CanalOtp {
    return this.modo === 'sms' ? 'SMS' : 'WHATSAPP';
  }

  /** Código do 503 quando não há como entregar o OTP. */
  get codigoIndisponivel(): string {
    return this.modo === 'sms' ? 'SMS_PROVIDER_NOT_CONFIGURED' : 'OTP_CHANNEL_NOT_CONFIGURED';
  }

  async resolver(tenantId: string): Promise<OtpCanalProvider | null> {
    if (this.modo === 'sms') return this.sms;
    // A config global (Matriz) é privada no banco (RLS Fase C): leitura com
    // elevação declarada, como SettingsService.findAll faz.
    const [daFranquia, daMatriz] = await executarComoRede('otp:canal-whatsapp', () => Promise.all([
      this.settings.findOwn(tenantId),
      this.settings.findOwn(null),
    ]));
    const cfg = lerConfigWhatsApp(daFranquia, 'TENANT') ?? lerConfigWhatsApp(daMatriz, 'MATRIZ');
    if (cfg) return new WhatsAppOtpProvider(cfg, this.integrations);
    return this.producao ? null : new LogSmsProvider(false, 'WHATSAPP');
  }
}
