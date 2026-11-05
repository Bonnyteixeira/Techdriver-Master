import { Logger } from '@nestjs/common';
import { IntegrationsService } from '../../integrations/integrations.service';
import { OtpCanalProvider, OtpEnvioFalhouError, mascararTelefone } from '../sms/sms-provider';

// RN-038 / B-03 — OTP por WhatsApp usando a MESMA integração cadastrada no
// painel (Plataforma & Integrações → WhatsApp, para a Matriz; wizard da
// franquia, para o tenant). Nenhum cadastro de credencial novo: lê as chaves
// WHATSAPP_* da tabela `settings`. Só as três chaves de template abaixo são
// novas, e só a Meta Cloud API as usa.
export const PROVEDORES_WHATSAPP_OTP = ['Evolution API', 'Z-API', 'Meta Cloud API'] as const;

// Meta Cloud API: Phone Number ID (não é o número; é o id do WhatsApp
// Manager), nome e idioma do template de AUTENTICAÇÃO aprovado e se ele tem o
// botão "copiar código" (padrão da Meta para autenticação — sim).
export const SETTING_META_PHONE_NUMBER_ID = 'WHATSAPP_META_PHONE_NUMBER_ID';
export const SETTING_OTP_TEMPLATE = 'WHATSAPP_OTP_TEMPLATE';
export const SETTING_OTP_TEMPLATE_IDIOMA = 'WHATSAPP_OTP_TEMPLATE_LANG';
export const SETTING_OTP_TEMPLATE_BOTAO = 'WHATSAPP_OTP_TEMPLATE_BUTTON';

export interface ConfigWhatsAppOtp {
  escopo: 'TENANT' | 'MATRIZ';
  provedor: (typeof PROVEDORES_WHATSAPP_OTP)[number];
  urlBase: string;
  apiKey: string;
  instancia: string;
  metaPhoneNumberId: string;
  template: string;
  templateIdioma: string;
  templateBotao: boolean;
}

// Um escopo só serve se estiver COMPLETO para o provedor — nunca mistura
// metade da franquia com metade da Matriz (mesma regra do FCM). Incompleto →
// null e o resolvedor tenta o próximo escopo.
export function lerConfigWhatsApp(s: Record<string, string>, escopo: ConfigWhatsAppOtp['escopo']): ConfigWhatsAppOtp | null {
  const provedor = (s.WHATSAPP_PROVIDER ?? '').trim() as ConfigWhatsAppOtp['provedor'];
  const apiKey = (s.WHATSAPP_API_KEY ?? '').trim();
  if (!PROVEDORES_WHATSAPP_OTP.includes(provedor) || !apiKey) return null;
  const cfg: ConfigWhatsAppOtp = {
    escopo,
    provedor,
    urlBase: (s.WHATSAPP_BASE_URL ?? '').trim(),
    apiKey,
    instancia: (s.WHATSAPP_INSTANCE_NAME ?? '').trim() || 'techdriver',
    metaPhoneNumberId: (s[SETTING_META_PHONE_NUMBER_ID] ?? '').trim(),
    template: (s[SETTING_OTP_TEMPLATE] ?? '').trim(),
    templateIdioma: (s[SETTING_OTP_TEMPLATE_IDIOMA] ?? '').trim() || 'pt_BR',
    templateBotao: (s[SETTING_OTP_TEMPLATE_BOTAO] ?? '').trim().toLowerCase() !== 'false',
  };
  if (provedor === 'Meta Cloud API') return cfg.metaPhoneNumberId && cfg.template ? cfg : null;
  return cfg.urlBase ? cfg : null;
}

export class WhatsAppOtpProvider implements OtpCanalProvider {
  readonly canal = 'WHATSAPP' as const;
  readonly nome: string;
  private readonly logger = new Logger('OtpCanal:whatsapp');

  constructor(private readonly cfg: ConfigWhatsAppOtp, private readonly integrations: IntegrationsService) {
    this.nome = `whatsapp:${cfg.provedor}`;
  }

  get escopo(): ConfigWhatsAppOtp['escopo'] {
    return this.cfg.escopo;
  }

  async enviar(telefoneE164: string, mensagem: string, meta: { codigo: string }): Promise<void> {
    const destino = telefoneE164.replace(/\D/g, '');
    const r = this.cfg.provedor === 'Meta Cloud API'
      ? await this.integrations.sendWhatsAppMetaTemplate({
        phoneNumberId: this.cfg.metaPhoneNumberId,
        accessToken: this.cfg.apiKey,
        destino,
        template: this.cfg.template,
        idioma: this.cfg.templateIdioma,
        parametros: [meta.codigo],
        botaoCodigo: this.cfg.templateBotao ? meta.codigo : null,
      })
      : await this.integrations.sendWhatsAppText(this.cfg.provedor, this.cfg.urlBase, this.cfg.apiKey, this.cfg.instancia, destino, mensagem);
    // Só telefone mascarado, provedor e escopo — o código nunca vai para o log.
    // (a resposta de erro do provedor pode ecoar parâmetros — mascara o código).
    if (!r.sent) {
      const motivo = r.message.split(meta.codigo).join('******');
      this.logger.warn(`OTP para ${mascararTelefone(telefoneE164)} NÃO entregue (${this.cfg.provedor}, ${this.cfg.escopo}): ${motivo}`);
      throw new OtpEnvioFalhouError('WHATSAPP', motivo);
    }
    this.logger.log(`OTP enviado por WhatsApp para ${mascararTelefone(telefoneE164)} (${this.cfg.provedor}, ${this.cfg.escopo})`);
  }
}
