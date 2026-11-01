// RN-038 / COMP-F0-02 — telefone confirmado por SMS antes de concluir o cadastro.
jest.mock('@core/api/axios', () => ({ api: { post: jest.fn() } }));

import { api } from '@core/api/axios';
import { mensagemOtp, phoneOtpService, telefoneJaVerificado, usePhoneVerificationStore } from './phoneOtp';

describe('RN-038 — OTP de telefone no app', () => {
  beforeEach(() => { usePhoneVerificationStore.getState().clear(); jest.clearAllMocks(); });

  it('envia e confere o código nas rotas públicas do backend', async () => {
    (api.post as jest.Mock).mockResolvedValueOnce({ data: { data: { verificationId: 'v1', reenviarEmSegundos: 60 } } });
    await phoneOtpService.enviar('t1', '(11) 99999-9999', 'CADASTRO_PASSAGEIRO');
    expect(api.post).toHaveBeenCalledWith('/public/phone-verification/send', { tenantId: 't1', phone: '(11) 99999-9999', purpose: 'CADASTRO_PASSAGEIRO' });
    (api.post as jest.Mock).mockResolvedValueOnce({ data: { data: { phoneVerificationToken: 'tok' } } });
    const r = await phoneOtpService.verificar('v1', '123456');
    expect(api.post).toHaveBeenLastCalledWith('/public/phone-verification/verify', { verificationId: 'v1', code: '123456' });
    expect(r.phoneVerificationToken).toBe('tok');
  });

  it('o token só vale para o mesmo número (trocar o telefone exige novo SMS)', () => {
    expect(telefoneJaVerificado('(11) 99999-9999')).toBe(false);
    usePhoneVerificationStore.getState().setVerified('(11) 99999-9999', 'tok');
    expect(telefoneJaVerificado('11999999999')).toBe(true);
    expect(telefoneJaVerificado('(11) 98888-7777')).toBe(false);
  });

  it('mensagens: provedor indisponível e telefone já cadastrado', () => {
    expect(mensagemOtp({ response: { status: 503, data: { code: 'SMS_PROVIDER_NOT_CONFIGURED' } } })).toMatch(/indisponível/);
    expect(mensagemOtp({ response: { status: 409, data: {} } })).toMatch(/já está cadastrado/);
  });
});
