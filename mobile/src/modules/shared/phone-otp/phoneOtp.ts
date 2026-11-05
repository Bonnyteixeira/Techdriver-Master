import { create } from 'zustand';
import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export type OtpPurpose = 'CADASTRO_PASSAGEIRO' | 'CADASTRO_MOTORISTA';

// D4 revisada (2026-11-01): o código sai por WhatsApp (padrão) ou SMS —
// quem decide é o backend, que devolve o canal no envio (e no 503).
export type CanalOtp = 'WHATSAPP' | 'SMS';

// RN-038 — telefone provado por OTP no cadastro. Estado só de sessão (nunca
// persistido): o token vale 30 min e é de uso único no POST do cadastro.
interface PhoneVerificationState {
  phoneDigits: string | null;
  token: string | null;
  setVerified: (phone: string, token: string) => void;
  clear: () => void;
}

export const usePhoneVerificationStore = create<PhoneVerificationState>((set) => ({
  phoneDigits: null,
  token: null,
  setVerified: (phone, token) => set({ phoneDigits: soDigitos(phone), token }),
  clear: () => set({ phoneDigits: null, token: null }),
}));

export function soDigitos(v: string): string {
  return String(v ?? '').replace(/\D/g, '');
}

// O token só serve para o MESMO telefone digitado no formulário.
export function telefoneJaVerificado(phone: string): boolean {
  const { phoneDigits, token } = usePhoneVerificationStore.getState();
  return !!token && phoneDigits === soDigitos(phone);
}

export const phoneOtpService = {
  async enviar(tenantId: string, phone: string, purpose: OtpPurpose): Promise<{ verificationId: string; reenviarEmSegundos: number; canal: CanalOtp }> {
    const { data } = await api.post(Endpoints.PHONE_OTP_SEND, { tenantId, phone, purpose });
    // Backend anterior à revisão da D4 não mandava `canal` — era sempre SMS.
    return { ...data.data, canal: data.data?.canal === 'WHATSAPP' ? 'WHATSAPP' : 'SMS' };
  },
  async verificar(verificationId: string, code: string): Promise<{ phoneVerificationToken: string }> {
    const { data } = await api.post(Endpoints.PHONE_OTP_VERIFY, { verificationId, code });
    return data.data;
  },
};

export function nomeCanal(canal: CanalOtp | null | undefined): string {
  return canal === 'SMS' ? 'SMS' : 'WhatsApp';
}

// Canal informado no erro (503 traz `canal`); sem ele, o padrão (WhatsApp).
export function canalDoErro(err: any): CanalOtp {
  return err?.response?.data?.canal === 'SMS' ? 'SMS' : 'WHATSAPP';
}

export function mensagemOtp(err: any): string {
  const code = err?.response?.data?.code;
  if (code === 'SMS_PROVIDER_NOT_CONFIGURED') return 'O envio de SMS está indisponível no momento. Tente novamente mais tarde.';
  if (code === 'OTP_CHANNEL_NOT_CONFIGURED') return `O envio do código por ${nomeCanal(canalDoErro(err))} está indisponível no momento. Tente novamente mais tarde.`;
  if (code === 'OTP_SEND_FAILED') {
    return canalDoErro(err) === 'WHATSAPP'
      ? 'Não conseguimos enviar o código por WhatsApp. Confira se o número tem WhatsApp e tente de novo.'
      : 'Não conseguimos enviar o código por SMS. Tente de novo.';
  }
  if (err?.response?.status === 409) return 'Este telefone já está cadastrado nesta cidade. Entre com sua conta.';
  const msg = err?.response?.data?.message;
  return Array.isArray(msg) ? msg.join(' ') : (msg ?? 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.');
}
